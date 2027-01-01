import {
	Button,
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuLabel,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuTrigger,
} from "@vetta-org/ui";
import type { ReactElement, ReactNode } from "react";

/** A button that shows the current choice and opens the others. */
export function ChoiceMenu({
	label,
	value,
	options,
	align = "start",
	children,
	onChange,
}: {
	label: string;
	value: string;
	options: readonly { value: string; label: string }[];
	align?: "start" | "end";
	/** What the button shows; the chosen option's label when left out. */
	children?: ReactNode;
	onChange: (value: string) => void;
}): ReactElement {
	const chosen = options.find((option) => option.value === value)?.label ?? value;
	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button variant="ghost" size="sm" aria-label={`${label}: ${chosen}`} title={label} style={{ minWidth: 0 }}>
					{children ?? <span className="truncate">{chosen}</span>}
					<span aria-hidden="true" className="icon-[solar--alt-arrow-down-linear] size-3 shrink-0" />
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align={align} style={{ maxHeight: "min(24rem, 70vh)", overflowY: "auto" }}>
				<DropdownMenuLabel>{label}</DropdownMenuLabel>
				<DropdownMenuRadioGroup value={value} onValueChange={onChange}>
					{options.map((option) => (
						<DropdownMenuRadioItem key={option.value} value={option.value}>
							{option.label}
						</DropdownMenuRadioItem>
					))}
				</DropdownMenuRadioGroup>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
