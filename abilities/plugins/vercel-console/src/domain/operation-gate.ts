import { z } from "zod";
import { Observable } from "../shared/state/observable";
import type { FolderBook } from "./folder-book";
import { redactText } from "./redaction";
import { SerialFile, type TextStorage } from "./serial-file";
import type { OperationOutcome, VercelClient } from "./vercel-client";
import { failureFromError, VercelFailure } from "./vercel-failure";
import {
	buildsAgain,
	OPERATION_KINDS,
	operationArgs,
	operationCommand,
	operationImpact,
	operationTarget,
	type UploadPlan,
	type VercelOperation,
} from "./vercel-operations";

export type OperationActor = { kind: "user" } | { kind: "agent"; sessionId: string };

export const OPERATION_STATUSES = ["waiting", "running", "succeeded", "failed", "declined", "expired"] as const;
export type OperationStatus = (typeof OPERATION_STATUSES)[number];

const recordSchema = z.object({
	id: z.string(),
	kind: z.enum(OPERATION_KINDS),
	impact: z.enum(["preview", "production"]),
	/** A production build will run, because the promoted deployment is a preview. */
	buildsAgain: z.boolean(),
	team: z.object({ slug: z.string(), name: z.string() }).nullable(),
	project: z.object({ id: z.string(), name: z.string() }),
	/** Folder for an upload, otherwise the deployment's address. */
	target: z.string(),
	/** Commit of the deployment acted on. */
	summary: z.string().nullable(),
	/** Live addresses that change; empty for a preview. */
	domains: z.array(z.string()),
	upload: z.object({ files: z.number(), bytes: z.number(), secrets: z.array(z.string()) }).nullable(),
	/** Id of the deployment acted on, when there is one. */
	sourceId: z.string().nullable(),
	command: z.string(),
	actor: z.discriminatedUnion("kind", [
		z.object({ kind: z.literal("user") }),
		z.object({ kind: z.literal("agent"), sessionId: z.string() }),
	]),
	reason: z.string(),
	status: z.enum(OPERATION_STATUSES),
	requestedAt: z.number(),
	finishedAt: z.number().nullable(),
	approvedBy: z.enum(["user", "remembered"]).nullable(),
	output: z.string(),
	/** New deployment, when the operation started one. */
	deploymentId: z.string().nullable(),
	url: z.string().nullable(),
	/** Whether Vercel confirmed that the live site moved. Null when that does not apply. */
	confirmed: z.boolean().nullable(),
});
/** What happened, in a form that is safe to store and show: secrets hidden. */
export type OperationRecord = z.infer<typeof recordSchema>;

/** What was true when the request was made. Approval only counts while it still is. */
interface Circumstances {
	accountId: string;
	productionId: string | null;
}

const HISTORY = 200;
const OUTPUT_LIMIT = 6_000;
const EXPIRY_MS = 10 * 60_000;
const CONFIRM_FOR_MS = 90_000;
const CONFIRM_EVERY_MS = 3_000;

export const isOpen = (record: OperationRecord): boolean => record.status === "waiting" || record.status === "running";
const trimOutput = (output: string): string => {
	const redacted = redactText(output);
	return redacted.length > OUTPUT_LIMIT ? `…${redacted.slice(-OUTPUT_LIMIT)}` : redacted;
};

const memorable = (impact: OperationRecord["impact"], subject: { upload?: UploadPlan | null }): boolean =>
	impact === "preview" && !subject.upload?.secrets.length;

/** The request no longer matches reality, so nothing was run. */
class StaleRequest extends Error {}

/**
 * The single way to change anything on Vercel, for the user's clicks and for agents alike. An agent's
 * request waits for the user; anything that touches the live site waits every time.
 */
export class OperationGate {
	/** Newest first. */
	readonly records = new Observable<readonly OperationRecord[]>([]);
	private readonly operations = new Map<string, { operation: VercelOperation; circumstances: Circumstances }>();
	private readonly expiry = new Map<string, ReturnType<typeof setTimeout>>();
	private readonly remembered = new Set<string>();
	private readonly file: SerialFile;
	private loading: Promise<void> | null = null;
	private disposed = false;

	constructor(
		private readonly client: VercelClient,
		private readonly folders: FolderBook,
		storage: TextStorage,
		onStorageError: (error: unknown) => void,
		private readonly onChanged: () => void,
		private readonly confirmEvery = CONFIRM_EVERY_MS,
	) {
		this.file = new SerialFile(storage, "operations.json", onStorageError);
	}

	load(): Promise<void> {
		this.loading ??= this.file.read().then((value) => {
			const parsed = z.array(recordSchema).safeParse(value ?? []);
			if (!parsed.success) return;
			// Nothing survives a restart to finish these, so do not leave them looking alive.
			const earlier = parsed.data.map(
				(record): OperationRecord =>
					isOpen(record) ? { ...record, status: "expired", finishedAt: record.requestedAt } : record,
			);
			this.records.update((records) => [...records, ...earlier].slice(0, HISTORY));
		});
		return this.loading;
	}

	dispose(): void {
		if (this.disposed) return;
		this.disposed = true;
		for (const timer of this.expiry.values()) clearTimeout(timer);
		this.expiry.clear();
		this.operations.clear();
		const now = Date.now();
		// Settle everything, so no agent call is left hanging. Vercel may still finish what was started.
		this.records.update((records) =>
			records.map((record) => {
				if (!isOpen(record)) return record;
				return record.status === "waiting"
					? { ...record, status: "expired", finishedAt: now }
					: { ...record, status: "failed", finishedAt: now, output: "Youth stopped following this operation." };
			}),
		);
		this.persist();
	}

	get(id: string): OperationRecord | null {
		return this.records.get().find((record) => record.id === id) ?? null;
	}

	/**
	 * Ask for an operation. Follow the returned record with `settled`. Rejects when the operation is
	 * malformed or its project cannot be read, because then nobody could judge it.
	 */
	async submit(operation: VercelOperation, actor: OperationActor, reason = ""): Promise<OperationRecord> {
		operationArgs(operation);
		const [account, project] = await Promise.all([
			this.client.account(),
			this.client.project(operation.project.id, operation.team),
		]);
		if (this.disposed) throw new Error("The Vercel plugin is shutting down");
		const circumstances = { accountId: account.id, productionId: project.production?.id ?? null };
		const impact = operationImpact(operation);
		const approvedBy =
			actor.kind === "user"
				? "user"
				: this.remembered.has(this.rememberKey(operation, actor.sessionId)) &&
						memorable(impact, "upload" in operation ? operation : {})
					? "remembered"
					: null;
		const record: OperationRecord = {
			id: crypto.randomUUID(),
			kind: operation.kind,
			impact,
			buildsAgain: buildsAgain(operation),
			team: operation.team ? { slug: operation.team.slug, name: operation.team.name } : null,
			project: { id: project.id, name: project.name },
			target: operationTarget(operation),
			summary: "deployment" in operation ? redactText(operation.deployment.summary ?? "") || null : null,
			domains: impact === "production" ? (project.production?.domains.slice(0, 3) ?? []) : [],
			upload: operation.kind === "deploy-preview" ? operation.upload : null,
			sourceId: "deployment" in operation ? operation.deployment.id : null,
			command: operationCommand(operation),
			actor,
			reason: redactText(reason.trim()),
			status: "waiting",
			requestedAt: Date.now(),
			finishedAt: null,
			approvedBy,
			output: "",
			deploymentId: null,
			url: null,
			confirmed: null,
		};
		this.operations.set(record.id, { operation, circumstances });
		this.records.update((records) => {
			const next = [record, ...records];
			return next.filter((item, index) => index < HISTORY || isOpen(item));
		});
		if (approvedBy) void this.execute(record.id, true);
		else
			this.expiry.set(
				record.id,
				setTimeout(() => this.close(record.id, "expired"), EXPIRY_MS),
			);
		return this.get(record.id)!;
	}

	/** Resolves once the operation has run or was turned down. */
	settled(id: string): Promise<OperationRecord> {
		return new Promise((resolve, reject) => {
			const check = (): boolean => {
				const record = this.get(id);
				if (record && isOpen(record)) return false;
				if (record) resolve(record);
				else reject(new Error("The operation is no longer on record"));
				return true;
			};
			if (check()) return;
			const unsubscribe = this.records.subscribe(() => {
				if (check()) unsubscribe();
			});
		});
	}

	/** The user's yes. `remember` skips the question for the same preview change in this conversation. */
	approve(id: string, remember = false): void {
		const record = this.get(id);
		const entry = this.operations.get(id);
		if (record?.status !== "waiting" || !entry) return;
		if (remember && this.canRemember(record) && record.actor.kind === "agent")
			this.remembered.add(this.rememberKey(entry.operation, record.actor.sessionId));
		this.patch(id, { approvedBy: "user" });
		void this.execute(id);
	}

	decline(id: string): void {
		if (this.get(id)?.status === "waiting") this.close(id, "declined");
	}

	/** The live site, and uploads with files that may hold secrets, are asked about every time. */
	canRemember(record: OperationRecord): boolean {
		return record.actor.kind === "agent" && memorable(record.impact, record);
	}

	clearHistory(): void {
		this.records.update((records) => records.filter(isOpen));
		this.persist();
	}

	private rememberKey(operation: VercelOperation, sessionId: string): string {
		const folder = operation.kind === "deploy-preview" ? operation.directory : "";
		return [sessionId, operation.kind, operation.project.id, folder].join("\n");
	}

	/** `justAsked` means account and project were read a moment ago, in `submit`. */
	private async execute(id: string, justAsked = false): Promise<void> {
		const entry = this.operations.get(id);
		if (!entry) return;
		this.operations.delete(id);
		clearTimeout(this.expiry.get(id));
		this.expiry.delete(id);
		this.patch(id, { status: "running" });
		let changes: Partial<OperationRecord>;
		try {
			if (!justAsked) await this.verifyCircumstances(entry.operation, entry.circumstances);
			await this.verifySource(entry.operation, entry.circumstances);
			if (this.disposed) return;
			const startedAt = Date.now();
			const outcome = await this.client.execute(entry.operation);
			changes = await this.conclude(entry.operation, outcome, startedAt);
		} catch (error) {
			changes =
				error instanceof StaleRequest
					? { status: "expired", output: error.message }
					: { status: "failed", output: trimOutput(failureFromError(error).message) };
		}
		if (this.disposed) return;
		this.patch(id, { ...changes, finishedAt: Date.now() });
		this.persist();
		this.onChanged();
	}

	/** Minutes can pass before a yes. Check that it would still do what the user was shown. */
	private async verifyCircumstances(operation: VercelOperation, before: Circumstances): Promise<void> {
		const [account, project] = await Promise.all([
			this.client.account(),
			this.client.project(operation.project.id, operation.team),
		]);
		if (account.id !== before.accountId)
			throw new StaleRequest("The Vercel CLI is now signed in to another account; nothing was run.");
		const productionId = project.production?.id ?? null;
		const goesLive = operationImpact(operation) === "production";
		if (productionId !== before.productionId && (goesLive || productionId === null))
			throw new StaleRequest("The live version changed while this request waited; nothing was run.");
	}

	private async verifySource(operation: VercelOperation, before: Circumstances): Promise<void> {
		if (operation.kind === "deploy-preview") {
			const link = await this.folders.check(operation.linkedFolder, true);
			if (link?.projectId !== operation.project.id || link.directory !== operation.linkedFolder)
				throw new StaleRequest("The folder is no longer linked to this project; nothing was run.");
			if (!operation.firstDeployment && before.productionId === null)
				throw new StaleRequest("This project has no live version, so an upload would go live; nothing was run.");
			return;
		}
		const deployment = await this.client.deployment(operation.deployment.id, operation.team);
		if (deployment.projectId !== operation.project.id || deployment.target !== operation.deployment.target)
			throw new StaleRequest("The deployment no longer matches this request; nothing was run.");
		if (operation.kind !== "redeploy" && deployment.state !== "READY")
			throw new StaleRequest("Only a deployment that finished building can go live; nothing was run.");
		if (operation.kind !== "redeploy" && deployment.id === before.productionId)
			throw new StaleRequest("This deployment is already the live version; nothing was run.");
	}

	private async conclude(
		operation: VercelOperation,
		outcome: OperationOutcome,
		startedAt: number,
	): Promise<Partial<OperationRecord>> {
		const result = {
			status: "succeeded" as const,
			output: trimOutput(outcome.output),
			deploymentId: outcome.deploymentId,
			url: outcome.url,
		};
		if (operation.kind === "deploy-preview" || operation.kind === "redeploy") {
			if (result.deploymentId || !result.url) return result;
			// `redeploy` only prints the address. Failing to look up the id does not undo the deployment.
			const created = await this.client.deployment(result.url, operation.team).catch(() => null);
			return { ...result, deploymentId: created?.id ?? null };
		}
		if (buildsAgain(operation)) return result;
		return { ...result, confirmed: await this.confirmLive(operation, startedAt) };
	}

	/** Moving the domains happens after the command returns. Rejects when Vercel says it failed. */
	private async confirmLive(
		operation: Extract<VercelOperation, { deployment: unknown }>,
		startedAt: number,
	): Promise<boolean> {
		while (!this.disposed && Date.now() - startedAt < CONFIRM_FOR_MS) {
			const project = await this.client.project(operation.project.id, operation.team).catch(() => null);
			const request = project?.aliasRequest;
			// The two clocks differ a little, so accept a request from shortly before.
			if (request?.toDeploymentId === operation.deployment.id && request.requestedAt > startedAt - 60_000) {
				if (request.status === "succeeded") return true;
				if (request.status === "failed" || request.status === "skipped")
					throw new VercelFailure("failed", `Vercel could not move the domains (${request.status}).`);
			}
			await new Promise((resolve) => setTimeout(resolve, this.confirmEvery));
		}
		return false;
	}

	private close(id: string, status: "declined" | "expired"): void {
		clearTimeout(this.expiry.get(id));
		this.expiry.delete(id);
		this.operations.delete(id);
		this.patch(id, { status, finishedAt: Date.now() });
		this.persist();
	}

	private patch(id: string, changes: Partial<OperationRecord>): void {
		this.records.update((records) => records.map((record) => (record.id === id ? { ...record, ...changes } : record)));
	}

	private persist(): void {
		// Loading first keeps an early write from replacing the history that was not read yet.
		void this.load()
			.catch(() => {})
			.then(() => this.file.write(this.records.get()));
	}
}
