/**
 * 共享对话框 — 统一使用 dbx 设计系统的弹窗外壳（.dbx-dialog）。
 *
 * 不用 window.confirm / alert / prompt：宿主 webview 里原生 confirm 会渲染成带应用名
 * 的浏览器弹窗（标题直接显示产品名，风格与主程序完全不一致，且无法定制按钮）。
 * 这里提供可组合的 DbxDialog 与 DbxConfirmDialog，视觉与主程序/插件其它弹窗一致：
 * 圆角 sheet、抬升标题条、居中标题、右下操作组，无产品品牌标题/图标。
 */

import { useEffect, type JSX, type ReactNode } from "react";
import { PanelPortal } from "./panel-portal";

export interface DbxDialogProps {
	title: ReactNode;
	/** 可选通用语义图标（lucide 名，不含 icon- 前缀）；不要传品牌图标。 */
	icon?: string;
	onClose: () => void;
	children: ReactNode;
	footer?: ReactNode;
	size?: "sm" | "default" | "wide";
	role?: "dialog" | "alertdialog";
	className?: string;
}

export function DbxDialog({
	title,
	icon,
	onClose,
	children,
	footer,
	size = "default",
	role = "dialog",
	className = "",
}: DbxDialogProps): JSX.Element {
	useEffect(() => {
		function onKey(e: KeyboardEvent): void {
			if (e.key !== "Escape") return;
			e.preventDefault();
			e.stopPropagation();
			onClose();
		}
		document.addEventListener("keydown", onKey, true);
		return () => document.removeEventListener("keydown", onKey, true);
	}, [onClose]);

	const sizeClass = size === "sm" ? " dbx-dialog--sm" : size === "wide" ? " dbx-dialog--wide" : "";
	return (
		<PanelPortal>
			<div className="dbx-modal-backdrop" onClick={onClose} role="presentation">
				<div
					className={`dbx-dialog${sizeClass}${className ? ` ${className}` : ""}`}
					onClick={(e) => e.stopPropagation()}
					role={role}
					aria-modal="true"
				>
					<div className="dbx-dialog__head">
						{icon ? <span className={`icon-[lucide--${icon}] h-4 w-4 shrink-0 text-muted`} aria-hidden="true" /> : null}
						<h3 className="dbx-dialog__title">{title}</h3>
						<button
							type="button"
							onClick={onClose}
							title="关闭"
							aria-label="关闭"
							className="dbx-iconbtn"
						>
							<span className="icon-[lucide--x] h-3.5 w-3.5" />
						</button>
					</div>
					<div className="dbx-dialog__body">{children}</div>
					{footer ? <div className="dbx-dialog__foot dbx-dialog__foot--end">{footer}</div> : null}
				</div>
			</div>
		</PanelPortal>
	);
}

export interface DbxConfirmDialogProps {
	title: string;
	message: ReactNode;
	confirmLabel?: string;
	cancelLabel?: string;
	tone?: "default" | "danger";
	busy?: boolean;
	onConfirm: () => void;
	onCancel: () => void;
}

export function DbxConfirmDialog({
	title,
	message,
	confirmLabel = "确定",
	cancelLabel = "取消",
	tone = "default",
	busy = false,
	onConfirm,
	onCancel,
}: DbxConfirmDialogProps): JSX.Element {
	return (
		<DbxDialog
			title={title}
			role="alertdialog"
			onClose={() => { if (!busy) onCancel(); }}
			footer={
				<>
					<button type="button" className="dbx-btn" onClick={onCancel} disabled={busy}>
						{cancelLabel}
					</button>
					<button
						type="button"
						className={`dbx-btn ${tone === "danger" ? "dbx-btn--danger-solid" : "primary"}`}
						onClick={onConfirm}
						disabled={busy}
					>
						{confirmLabel}
					</button>
				</>
			}
		>
			<p className="m-0 text-[12px] leading-relaxed text-muted">{message}</p>
		</DbxDialog>
	);
}