import { useTranslation } from "@vetta-org/plugin-sdk";
import {
	Button,
	cn,
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	INPUT_FILL_CLASS,
	Input,
	TEXTAREA_FILL_CLASS,
} from "@vetta-org/ui";
import { type FormEvent, type ReactElement, useId, useState } from "react";
import { PLUGIN_ROOT } from "./parts";
import { type SavedPrompt, titleOf } from "./prompts";
import { runtime } from "./runtime";

/** Creates a prompt, or edits the one passed in. */
export function PromptEditor({
	prompt,
	onClose,
}: {
	readonly prompt?: SavedPrompt;
	readonly onClose: () => void;
}): ReactElement {
	const { t } = useTranslation();
	const [title, setTitle] = useState(prompt?.title ?? "");
	const [content, setContent] = useState(prompt?.content ?? "");
	const id = useId();
	const ready = content.trim() !== "";

	const save = (event: FormEvent): void => {
		event.preventDefault();
		if (!ready) return;
		const { store } = runtime();
		if (prompt) store.edit(prompt.id, { title, content });
		else store.add({ title, content });
		onClose();
	};

	return (
		<Dialog open onOpenChange={(open) => !open && onClose()}>
			<DialogContent {...PLUGIN_ROOT} className="max-w-lg" showCloseButton={false}>
				<form
					onSubmit={save}
					onKeyDown={(event) => {
						if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) save(event);
					}}
					className="flex min-w-0 flex-col gap-5"
				>
					<DialogHeader>
						<DialogTitle>{t(prompt ? "editor.edit" : "editor.new")}</DialogTitle>
						<DialogDescription>{t("editor.hint")}</DialogDescription>
					</DialogHeader>
					<div className="flex flex-col gap-4">
						<label htmlFor={`${id}-content`} className="flex flex-col gap-1.5 text-[12px] font-medium text-foreground">
							{t("editor.content")}
							<textarea
								id={`${id}-content`}
								autoFocus
								rows={7}
								value={content}
								onChange={(event) => setContent(event.target.value)}
								placeholder={t("editor.contentPlaceholder")}
								className={cn(
									TEXTAREA_FILL_CLASS,
									"field-sizing-content max-h-[45vh] min-h-40 resize-none px-3 text-[13px] leading-relaxed font-normal",
								)}
							/>
						</label>
						<label htmlFor={`${id}-title`} className="flex flex-col gap-1.5 text-[12px] font-medium text-foreground">
							{t("editor.title")}
							<Input
								id={`${id}-title`}
								value={title}
								onChange={(event) => setTitle(event.target.value)}
								placeholder={titleOf({ title: "", content }) || t("editor.titlePlaceholder")}
								className={cn(INPUT_FILL_CLASS, "h-9 px-3 text-[13px] font-normal md:text-[13px]")}
							/>
						</label>
					</div>
					<DialogFooter>
						<Button type="button" variant="ghost" onClick={onClose}>
							{t("action.cancel")}
						</Button>
						<Button type="submit" variant="primary" disabled={!ready}>
							{t("action.save")}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}

export function DeletePrompt({
	prompt,
	onClose,
}: {
	readonly prompt: SavedPrompt;
	readonly onClose: () => void;
}): ReactElement {
	const { t } = useTranslation();
	return (
		<Dialog open onOpenChange={(open) => !open && onClose()}>
			<DialogContent {...PLUGIN_ROOT} className="max-w-sm" showCloseButton={false}>
				<DialogHeader>
					<DialogTitle>{t("delete.title", { title: prompt.title })}</DialogTitle>
					<DialogDescription>{t("delete.hint")}</DialogDescription>
				</DialogHeader>
				<DialogFooter>
					<Button variant="ghost" onClick={onClose}>
						{t("action.cancel")}
					</Button>
					<Button
						variant="destructive"
						onClick={() => {
							runtime().store.remove(prompt.id);
							onClose();
						}}
					>
						{t("action.delete")}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
