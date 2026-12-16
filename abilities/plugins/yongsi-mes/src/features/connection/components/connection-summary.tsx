import { suggestWebUrl } from "../../../domain/connection-settings.js";
import { ActionButton } from "../../../shared/components/action-button.js";
import { LoadingSpinner } from "../../../shared/components/loading-spinner.js";
import { useMesSnapshot } from "../../../shared/hooks/use-runtime-snapshot.js";
import type { MesUiDeps } from "../../../shared/plugin-deps.js";

/** 连接后的状态条：账号 / 角色 / 服务端版本 / 工具数 + 打开 MES 网页、刷新、断开。 */
export function ConnectionSummary({ deps }: { deps: MesUiDeps }) {
	const { runtime, t, notify } = deps;
	const snapshot = useMesSnapshot(runtime);
	const { state, home, homeLoading } = snapshot;
	const webUrl = state.config.authUrl.trim() || suggestWebUrl(state.config.baseUrl);

	const openWeb = async () => {
		try {
			await deps.ui.openExternal(webUrl);
		} catch (error) {
			notify({ message: t("notify.openWebFailed"), error });
		}
	};

	const refresh = async () => {
		try {
			await runtime.refreshHome();
		} catch (error) {
			notify({ message: t("notify.dashboardFailed"), error });
		}
	};

	const disconnect = async () => {
		await runtime.disconnect();
	};

	return (
		<div className="flex flex-wrap items-center gap-x-5 gap-y-3">
			<div className="flex min-w-0 flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-muted-foreground">
				<span className="font-medium text-foreground">{state.login?.nick_name ?? state.login?.username ?? state.config.username}</span>
				{state.login?.roles?.length ? <span>{t("connection.roles", { roles: state.login.roles.join(" / ") })}</span> : null}
				{state.login?.server_version ? <span>{t("connection.serverVersion", { version: state.login.server_version })}</span> : null}
				<span>{t("connection.toolsReady", { count: state.tools.length })}</span>
				{home?.todos?.length ? <span>{t("connection.todoCount", { count: home.todos.length })}</span> : null}
			</div>
			<div className="ml-auto flex shrink-0 items-center gap-2">
				{webUrl ? (
					<ActionButton size="sm" variant="ghost" onClick={() => void openWeb()} disabled={!webUrl}>
						<span className="icon-[solar--square-arrow-right-up-linear]" />
						{t("connection.openWeb")}
					</ActionButton>
				) : null}
				<ActionButton size="sm" variant="ghost" onClick={() => void refresh()} disabled={homeLoading}>
					{homeLoading ? <LoadingSpinner /> : <span className="icon-[solar--refresh-square-linear]" />}
					{t("common.refresh")}
				</ActionButton>
				<ActionButton size="sm" onClick={() => void disconnect()}>
					{t("connection.logout")}
				</ActionButton>
			</div>
		</div>
	);
}
