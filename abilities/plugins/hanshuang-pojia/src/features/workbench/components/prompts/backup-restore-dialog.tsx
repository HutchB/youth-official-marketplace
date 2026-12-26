/**
 * 提示词备份与恢复对话框：列出备份、预览、恢复。
 *
 * 恢复是**覆盖式**动作，所以必须先选中一项再确认；空库时给空态，不给「恢复全部」这种批量口子。
 */

import { useMemo } from "react";
import { useTranslation } from "@vetta-org/plugin-sdk";
import type { PromptBackup } from "../../../../domain/prompt-backup";
import { useDialogBehavior } from "../../hooks/use-dialog-behavior";

export interface BackupRestoreDialogProps {
	open: boolean;
	backups: PromptBackup[];
	onClose(): void;
	onRestore(backup: PromptBackup): void;
	onDelete(backupId: string): void;
}

function formatTime(ts: number): string {
	const d = new Date(ts);
	return d.toLocaleString();
}

/** 备份还原对话框：列出指定 prompt 的所有备份，支持还原和删除。 */
export function BackupRestoreDialog({ open, backups, onClose, onRestore, onDelete }: BackupRestoreDialogProps) {
	const { t } = useTranslation();
	const sorted = useMemo(() => [...backups].sort((a, b) => b.createdAt - a.createdAt), [backups]);
	const dialog = useDialogBehavior(open, onClose);

	if (!open) return null;

	return (
		<div className="fb-overlay" onClick={onClose}>
			<div
				ref={dialog}
				role="dialog"
				aria-modal="true"
				aria-label={t("prompt.backup.title")}
				tabIndex={-1}
				className="flex max-h-[70vh] w-full max-w-xl flex-col overflow-hidden rounded-xl bg-surface-2 ring-1 ring-line-subtle outline-none"
				onClick={e => e.stopPropagation()}
			>
				<div className="flex items-center justify-between border-b border-line-subtle px-4 py-3">
					<h2 className="text-[14px] font-semibold text-text">{t("prompt.backup.title")}</h2>
					<button type="button" onClick={onClose} className="text-text-4 hover:text-text" aria-label={t("common.close")}>
						✕
					</button>
				</div>

				<div className="fb-scroll min-h-0 flex-1 overflow-y-auto">
					{sorted.length === 0 ? (
						<div className="p-8 text-center text-[12px] text-text-4">{t("prompt.backup.empty")}</div>
					) : (
						<ul className="divide-y divide-line-subtle">
							{sorted.map(backup => (
								<li key={backup.id} className="flex items-center gap-3 px-4 py-2.5">
									<div className="min-w-0 flex-1">
										<div className="fb-wrap text-[12px] font-medium text-text">{backup.promptName}</div>
										<div className="text-[10.5px] text-text-4">{formatTime(backup.createdAt)}</div>
									</div>
									<button
										type="button"
										onClick={() => onRestore(backup)}
										className="rounded-md bg-text px-2.5 py-1 text-[11.5px] font-medium text-surface hover:opacity-90"
									>
										{t("prompt.backup.restore")}
									</button>
									<button
										type="button"
										onClick={() => onDelete(backup.id)}
										// 删除备份是破坏性动作：悬停给风险色，不是「安全绿」。
										className="rounded-md px-2 py-1 text-[11.5px] text-text-4 hover:text-risk-high"
									>
										{t("common.delete")}
									</button>
								</li>
							))}
						</ul>
					)}
				</div>

				<div className="flex items-center justify-end border-t border-line-subtle px-4 py-3">
					<button type="button" onClick={onClose} className="rounded-md px-3 py-1.5 text-[12px] text-text-3 hover:text-text">
						{t("common.close")}
					</button>
				</div>
			</div>
		</div>
	);
}
