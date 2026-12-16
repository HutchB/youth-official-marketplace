import type { InputHTMLAttributes, ReactNode } from "react";

export const TEXT_INPUT_CLASS =
	"mes-input h-8 w-full rounded-lg border border-border bg-background px-2.5 text-sm text-foreground placeholder:text-muted-foreground";

export function TextInput(props: InputHTMLAttributes<HTMLInputElement>) {
	return <input {...props} className={`${TEXT_INPUT_CLASS} ${props.className ?? ""}`} />;
}

/** 带标签与说明的表单字段；说明文字只在需要时出现。 */
export function TextField({
	label,
	hint,
	children,
}: {
	label: string;
	hint?: string;
	children: ReactNode;
}) {
	return (
		<label className="flex min-w-0 flex-col gap-1">
			<span className="text-xs font-medium text-muted-foreground">{label}</span>
			{children}
			{hint ? <span className="text-[11px] leading-4 text-muted-foreground">{hint}</span> : null}
		</label>
	);
}
