import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import type { ReactElement } from "react";
import { Input as HostInput, cn } from "@vetta-org/ui";

const HostTextInput = HostInput as unknown as (props: InputHTMLAttributes<HTMLInputElement>) => ReactElement;

export function Switch({ checked, onChange, label, disabled = false }: { checked: boolean; onChange: (next: boolean) => void; label: string; disabled?: boolean }): ReactElement {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-[22px] w-[40px] shrink-0 cursor-pointer items-center rounded-full p-[2px] transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${checked ? "bg-primary" : "bg-[var(--vt-well)]"}`}
    >
      <span className={`block size-[16px] rounded-full transition-transform duration-150 ${checked ? "translate-x-[18px] bg-[var(--primary-foreground)]" : "translate-x-0 bg-[var(--muted-foreground)]/70"}`} />
    </button>
  );
}

export function Field({ label, children, hint }: { label: ReactNode; children: ReactNode; hint?: string }): ReactElement {
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="vt-field-label text-[12px] font-medium text-muted-foreground">{label}</span>
      {children}
      {hint ? <span className="text-[11px] leading-snug text-muted-foreground/75">{hint}</span> : null}
    </label>
  );
}

// tailwind.config.js 已开启 important: true，这里不再叠 `!`，让调用方传入的 h-10 / text-[13.5px] 能被 cn 正确合并覆盖。
const FIELD_BASE =
  "vt-field w-full rounded-[var(--vt-radius-control)] border border-transparent bg-[var(--vt-inset)] px-2.5 text-[12.5px] text-foreground outline-none transition-colors placeholder:text-muted-foreground/70 hover:border-border focus:border-primary focus:bg-card focus:ring-2 focus:ring-ring/20";

// 单行输入框带固定高度 h-8；textarea 不写固定 height（important 工具类会压掉原生 resize 拖拽后的内联 height），
// 由 rows / min-h 指定初始高度，右下角拖拽可自由调整。
const INPUT_CLASS = `h-8 ${FIELD_BASE}`;

export function TextInput(props: InputHTMLAttributes<HTMLInputElement>): ReactElement {
  return <HostTextInput {...props} className={cn(INPUT_CLASS, props.className)} />;
}

export function TextArea(props: TextareaHTMLAttributes<HTMLTextAreaElement>): ReactElement {
  return <textarea {...props} className={cn("min-h-20 resize-y py-2 leading-relaxed", FIELD_BASE, props.className)} />;
}

export function SelectInput(props: SelectHTMLAttributes<HTMLSelectElement>): ReactElement {
  return <select {...props} className={cn("cursor-pointer pr-7", INPUT_CLASS, props.className)} />;
}
