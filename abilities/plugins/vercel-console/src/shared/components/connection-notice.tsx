import { type PluginCliProviderStatus, useTranslation } from "@vetta-org/plugin-sdk";
import { Button, Spin } from "@vetta-org/ui";
import { type ReactElement, useEffect, useState } from "react";
import type { ConsoleDeck } from "../../console-deck";
import { CLI_PROVIDER_ID } from "../../constants";
import type { VercelFailure } from "../../domain/vercel-failure";
import { CodeLine } from "./code-line";
import { EmptyState } from "./empty-state";

const BUSY = new Set<PluginCliProviderStatus["phase"]>(["installing", "verifying"]);

/** Shown instead of a page while Vercel cannot be used, with the one step that fixes it. */
export function ConnectionNotice({ deck, failure }: { deck: ConsoleDeck; failure: VercelFailure }): ReactElement {
	const { t } = useTranslation();
	const [cli, setCli] = useState<PluginCliProviderStatus | null>(null);
	useEffect(() => {
		const subscription = deck.ctx.cliProviders.onStatusChanged((status) => {
			if (status.providerId === CLI_PROVIDER_ID) setCli(status);
		});
		return () => subscription.dispose();
	}, [deck]);
	const installing = cli !== null && BUSY.has(cli.phase);

	const install = (): void => {
		void deck.ctx.cliProviders
			.install(CLI_PROVIDER_ID)
			.then(() => deck.ctx.cliProviders.getStatus(CLI_PROVIDER_ID))
			.then((status) => {
				if (status.phase === "ready") deck.store.restart();
				else deck.reportError("error.install", new Error(status.message ?? status.phase));
			})
			.catch((error: unknown) => deck.reportError("error.install", error));
	};

	return (
		<EmptyState
			icon={failure.kind === "not-authenticated" ? "icon-[solar--login-2-linear]" : "icon-[solar--cloud-linear]"}
			title={t(`failure.${failure.kind}.title`)}
			detail={t(`failure.${failure.kind}.detail`)}
		>
			<div className="flex w-full max-w-md flex-col items-center gap-3">
				{failure.kind === "not-authenticated" ? (
					<div className="w-full text-left">
						<CodeLine text="vercel login" />
					</div>
				) : null}
				{failure.detail && failure.kind !== "not-authenticated" && failure.kind !== "not-installed" ? (
					<p className="max-h-24 overflow-y-auto font-mono text-[11px] text-muted-foreground [overflow-wrap:anywhere]">
						{failure.detail}
					</p>
				) : null}
				<div className="flex items-center gap-2">
					{failure.kind === "not-installed" ? (
						<Button size="sm" variant="primary" disabled={installing} onClick={install}>
							{installing ? <Spin size="sm" /> : null}
							{t(installing ? "connection.installing" : "connection.install")}
						</Button>
					) : null}
					<Button size="sm" variant="secondary" disabled={installing} onClick={() => deck.store.restart()}>
						{t(failure.kind === "not-authenticated" ? "connection.signedIn" : "common.retry")}
					</Button>
				</div>
				{installing && cli.recentOutput ? (
					<pre className="max-h-28 w-full overflow-auto whitespace-pre-wrap text-left font-mono text-[11px] text-muted-foreground">
						{cli.recentOutput.slice(-1_500)}
					</pre>
				) : null}
			</div>
		</EmptyState>
	);
}
