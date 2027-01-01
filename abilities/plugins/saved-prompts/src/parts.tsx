import { useTranslation } from "@vetta-org/plugin-sdk";
import { Button, cn, INPUT_FILL_CLASS, Input, Tooltip } from "@vetta-org/ui";
import type { ComponentProps, ReactElement } from "react";
import { runtime } from "./runtime";

/** Menus and dialogs render outside the plugin's own element; this lets its styles reach them. */
export const PLUGIN_ROOT = { "data-vetta-plugin-root": "saved-prompts" };

export function SearchField({ className, ...props }: ComponentProps<"input">): ReactElement {
	const { t } = useTranslation();
	return (
		<div className={cn("relative", className)}>
			<span
				aria-hidden
				className="icon-[solar--magnifer-linear] pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground/50"
			/>
			<Input
				type="text"
				placeholder={t("search.placeholder")}
				aria-label={t("search.placeholder")}
				className={cn(INPUT_FILL_CLASS, "pr-3 pl-8")}
				{...props}
			/>
		</div>
	);
}

export function IconButton({
	label,
	icon,
	...props
}: { readonly label: string; readonly icon: string } & ComponentProps<typeof Button>): ReactElement {
	return (
		<Tooltip content={label}>
			<Button variant="ghost" size="icon-sm" aria-label={label} {...props}>
				<span aria-hidden className={cn(icon, "size-4")} />
			</Button>
		</Tooltip>
	);
}

export function PinMark(): ReactElement {
	const { t } = useTranslation();
	return (
		<span role="img" aria-label={t("group.pinned")} className="icon-[solar--pin-bold] size-3 shrink-0 text-primary" />
	);
}

export function LoadFailed(): ReactElement {
	const { t } = useTranslation();
	return (
		<div
			role="alert"
			className="flex flex-col items-center gap-3 px-6 py-10 text-center text-[12px] text-muted-foreground"
		>
			<p>{t("load.failed")}</p>
			<Button variant="secondary" size="sm" onClick={() => void runtime().store.load()}>
				{t("load.retry")}
			</Button>
		</div>
	);
}
