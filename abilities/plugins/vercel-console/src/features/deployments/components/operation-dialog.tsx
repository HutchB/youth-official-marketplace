import { useTranslation } from "@vetta-org/plugin-sdk";
import type { ReactElement } from "react";
import type { ConsoleDeck } from "../../../console-deck";
import { type DeploymentAction, deploymentOperation } from "../../../domain/deployment-actions";
import { buildsAgain, operationCommand, operationImpact } from "../../../domain/vercel-operations";
import type { Deployment, Project, Team } from "../../../domain/vercel-types";
import { ConfirmDialog } from "../../../shared/components/confirm-dialog";
import { effectKey } from "../../approvals/services/operation-wording";
import { deploymentTitle } from "../services/deployment-text";

/** The user's own changes: say what is about to change, then do it. */
export function OperationDialog({
	deck,
	action,
	deployment,
	project,
	team,
	onClose,
}: {
	deck: ConsoleDeck;
	action: DeploymentAction;
	deployment: Deployment;
	project: Project;
	team: Team | null;
	onClose: () => void;
}): ReactElement {
	const { t } = useTranslation();
	const operation = deploymentOperation(action, deployment, project, team);
	const impact = operationImpact(operation);
	const facts: Array<[string, string | null | undefined]> = [
		[t("confirm.team"), team?.name],
		[t("confirm.project"), project.name],
		[
			t("confirm.version"),
			`${deploymentTitle(deployment, t)} (${deployment.commit?.sha?.slice(0, 7) ?? deployment.id})`,
		],
		[t("confirm.domains"), impact === "production" ? project.production?.domains.slice(0, 3).join("\n") : null],
	];

	const run = async (): Promise<void> => {
		try {
			const { id } = await deck.gate.submit(operation, { kind: "user" });
			const record = await deck.gate.settled(id);
			const name = t(`operation.${action}`);
			if (record.status === "succeeded") {
				const outcome = record.confirmed === true ? "live" : record.confirmed === false ? "unconfirmed" : "started";
				deck.ctx.ui.notify({ variant: "success", message: t(`operation.result.${outcome}`, { action: name }) });
				if (record.deploymentId)
					deck.open({ tab: "deployments", project: project.id, deployment: record.deploymentId });
			} else
				deck.ctx.ui.notify({
					variant: "error",
					message: t("operation.result.failed", { action: name }),
					error: new Error(record.output),
				});
		} catch (error) {
			deck.reportError("error.operation", error);
		}
	};

	return (
		<ConfirmDialog
			open
			title={t(`confirm.${action}.title`)}
			description={t(effectKey({ kind: action, impact, buildsAgain: buildsAgain(operation) }))}
			command={operationCommand(operation)}
			confirmLabel={t(`operation.${action}`)}
			destructive={impact === "production"}
			onConfirm={() => void run()}
			onClose={onClose}
		>
			<dl className="text-[12.5px]">
				{facts.map(([name, value]) =>
					value ? (
						<div key={name} className="flex gap-3 py-0.5">
							<dt className="w-20 shrink-0 text-muted-foreground">{name}</dt>
							<dd className="min-w-0 flex-1 whitespace-pre-line text-foreground/90 [overflow-wrap:anywhere]">
								{value}
							</dd>
						</div>
					) : null,
				)}
			</dl>
		</ConfirmDialog>
	);
}
