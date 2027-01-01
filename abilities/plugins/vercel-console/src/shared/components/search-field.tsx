import { useTranslation } from "@vetta-org/plugin-sdk";
import { INPUT_FILL_CLASS, Input } from "@vetta-org/ui";
import type { ReactElement } from "react";

export function SearchField({
	value,
	placeholder,
	onChange,
}: {
	value: string;
	placeholder: string;
	onChange: (value: string) => void;
}): ReactElement {
	const { t } = useTranslation();
	return (
		<div className="relative min-w-0">
			<span
				aria-hidden="true"
				className="icon-[solar--magnifier-linear] pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground/60"
			/>
			<Input
				value={value}
				onChange={(event) => onChange(event.target.value)}
				placeholder={placeholder}
				aria-label={placeholder}
				className={`${INPUT_FILL_CLASS} h-7 pl-7 pr-7`}
			/>
			{value ? (
				<button
					type="button"
					aria-label={t("common.clearSearch")}
					title={t("common.clearSearch")}
					onClick={() => onChange("")}
					className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
				>
					<span aria-hidden="true" className="icon-[solar--close-circle-linear] block size-3.5" />
				</button>
			) : null}
		</div>
	);
}
