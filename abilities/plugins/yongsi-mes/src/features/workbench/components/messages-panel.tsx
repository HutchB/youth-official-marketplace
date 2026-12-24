import type { MesMessageItem } from "../../../domain/mes-types.js";
import type { Translate } from "../../../shared/plugin-deps.js";
import { OverviewPanel } from "./overview-panel.js";

/** 我的消息：最近 4 条，未读圆点 + 标题 + 发件人/时间，点击跳转消息详情。 */
export function MessagesPanel({
	messages,
	unreadCount,
	t,
	onOpen,
}: {
	messages: readonly MesMessageItem[];
	unreadCount: number;
	t: Translate;
	onOpen: (path?: string) => Promise<void>;
}) {
	const shown = messages.slice(0, 4);
	return (
		<OverviewPanel
			title={t("dashboard.messages")}
			badge={
				unreadCount > 0 ? (
					<span className="rounded-full bg-accent px-2 py-0.5 text-[10px] font-semibold tabular-nums text-accent-foreground">
						{t("dashboard.unreadCount", { count: unreadCount })}
					</span>
				) : null
			}
			action={
				<button type="button" onClick={() => void onOpen("/my-message")} className="text-[11px] font-semibold text-primary">
					{t("dashboard.viewAll")}
				</button>
			}
		>
			{shown.length === 0 ? (
				<div className="flex flex-1 flex-col items-center justify-center gap-2 px-4 pb-8 pt-4 text-center">
					<span className="icon-[solar--letter-linear] text-xl text-muted-foreground opacity-50" />
					<p className="text-[12px] text-muted-foreground">{t("dashboard.noMessages")}</p>
				</div>
			) : (
				<div className="flex flex-1 flex-col px-2 pb-2 pt-1">
					{shown.map((message, index) => {
						const unread = message.status === "UNREAD";
						const meta = [message.senderNick, message.processTime].filter(Boolean).join(" · ");
						const content = previewText(message.messageContent);
						return (
							<button
								key={`${message.messageId ?? "message"}-${index}`}
								type="button"
								onClick={() => void onOpen(message.jumpUrl)}
								className={`flex w-full items-start gap-2 px-2.5 py-2.5 text-left transition-colors hover:bg-muted ${
									index > 0 ? "border-t border-border" : ""
								}`}
							>
								<span
									className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full"
									style={{ background: unread ? "var(--primary)" : "transparent" }}
								/>
								<div className="min-w-0 flex-1">
									<div
										className={`truncate text-[12px] leading-[18px] ${
											unread ? "font-semibold text-foreground" : "text-muted-foreground"
										}`}
									>
										{message.messageTitle || message.messageContent || "—"}
									</div>
									{meta ? <div className="mt-0.5 text-[11px] leading-4 text-muted-foreground">{meta}</div> : null}
									{content && content !== message.messageTitle ? (
										<div className="mt-1 truncate text-[11px] leading-4 text-muted-foreground">{content}</div>
									) : null}
								</div>
							</button>
						);
					})}
				</div>
			)}
		</OverviewPanel>
	);
}

function previewText(raw?: string): string {
	if (!raw) return "";
	return raw
		.replace(/<[^>]*>/g, " ")
		.replace(/&nbsp;/gi, " ")
		.replace(/\s+/g, " ")
		.trim();
}
