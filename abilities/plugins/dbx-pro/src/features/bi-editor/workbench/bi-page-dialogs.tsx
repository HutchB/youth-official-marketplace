/**
 * BI 工作台的页面操作弹窗（重命名 / 分享 / 删除确认）。
 *
 * 独立成组件而不是直接写在 BiWorkspace 里：三组弹窗都是纯受控 UI，
 * 状态与引擎动作仍在工作台容器里，这样窄而稳定的 DOM 测试可以直接覆盖
 * 「没有原生 confirm / input radio、控件走 dbx 设计系统」的约定。
 */

import type { JSX } from "react";
import type { BigscreenPage } from "../shared/hooks/use-bigscreen-pages";
import { DbxConfirmDialog, DbxDialog } from "../../../shared/components/dbx-dialog";
import { DbxInput } from "../../../shared/components/dbx-field";

export interface BiPageDialogsProps {
	/** 重命名弹窗：page 为 null 时不渲染。 */
	renamePage: BigscreenPage | null;
	renameValue: string;
	onRenameValueChange: (value: string) => void;
	onRename: (page: BigscreenPage) => void;
	onCloseRename: () => void;

	/** 分享弹窗。 */
	sharePage: BigscreenPage | null;
	shareType: "permanent" | "timed";
	onShareTypeChange: (value: "permanent" | "timed") => void;
	shareBusy: boolean;
	onShare: (page: BigscreenPage) => void;
	onCloseShare: () => void;

	/** 删除确认弹窗（替代浏览器原生 confirm）。 */
	deletePage: BigscreenPage | null;
	deleting: boolean;
	onDelete: (page: BigscreenPage) => void;
	onCloseDelete: () => void;
}

export function BiPageDialogs({
	renamePage,
	renameValue,
	onRenameValueChange,
	onRename,
	onCloseRename,
	sharePage,
	shareType,
	onShareTypeChange,
	shareBusy,
	onShare,
	onCloseShare,
	deletePage,
	deleting,
	onDelete,
	onCloseDelete,
}: BiPageDialogsProps): JSX.Element {
	return (
		<>
			{renamePage ? (
				<DbxDialog
					title="重命名看板"
					size="sm"
					onClose={onCloseRename}
					footer={
						<>
							<button type="button" className="dbx-btn" onClick={onCloseRename}>取消</button>
							<button type="button" className="dbx-btn primary" onClick={() => onRename(renamePage)}>确定</button>
						</>
					}
				>
					<label className="dbx-form-label" htmlFor="bi-rename-page-input">看板名称</label>
					<DbxInput
						id="bi-rename-page-input"
						autoFocus
						value={renameValue}
						onChange={(e) => onRenameValueChange(e.target.value)}
						onKeyDown={(e) => { if (e.key === "Enter") onRename(renamePage); }}
						placeholder="看板名称"
					/>
				</DbxDialog>
			) : null}

			{sharePage ? (
				<DbxDialog
					title={`分享「${sharePage.name}」`}
					size="sm"
					onClose={() => { if (!shareBusy) onCloseShare(); }}
					footer={
						<>
							<button type="button" className="dbx-btn" onClick={onCloseShare} disabled={shareBusy}>取消</button>
							<button
								type="button"
								className="dbx-btn primary"
								disabled={shareBusy}
								onClick={() => onShare(sharePage)}
							>
								<span className="icon-[lucide--link] h-3.5 w-3.5" />
								{shareBusy ? "生成中…" : "生成并复制"}
							</button>
						</>
					}
				>
					<div className="dbx-form-label">链接有效期</div>
					<div className="dbx-radio-group" role="radiogroup" aria-label="分享链接有效期">
						<button
							type="button"
							role="radio"
							aria-checked={shareType === "permanent"}
							className="dbx-radio-option"
							onClick={() => onShareTypeChange("permanent")}
						>
							<span className="dbx-radio-option__dot" aria-hidden="true" />
							<span className="min-w-0">
								<span className="dbx-radio-option__title">永久链接</span>
								<span className="dbx-radio-option__desc">长期有效，访问时展示最新内容</span>
							</span>
						</button>
						<button
							type="button"
							role="radio"
							aria-checked={shareType === "timed"}
							className="dbx-radio-option"
							onClick={() => onShareTypeChange("timed")}
						>
							<span className="dbx-radio-option__dot" aria-hidden="true" />
							<span className="min-w-0">
								<span className="dbx-radio-option__title">限期分享（7 天）</span>
								<span className="dbx-radio-option__desc">链接 7 天后自动失效</span>
							</span>
						</button>
					</div>
				</DbxDialog>
			) : null}

			{deletePage ? (
				<DbxConfirmDialog
					title="删除看板"
					message={`确认删除「${deletePage.name}」？此操作不可恢复。`}
					confirmLabel="删除"
					cancelLabel="取消"
					tone="danger"
					busy={deleting}
					onCancel={onCloseDelete}
					onConfirm={() => onDelete(deletePage)}
				/>
			) : null}
		</>
	);
}