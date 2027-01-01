import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";
import en from "../locales/en.json";

export function t(key: string, values: Record<string, string> = {}): string {
	const text = (en as Record<string, string>)[key];
	if (text === undefined) throw new Error(`Missing text: ${key}`);
	return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => values[name] ?? "");
}

// The host supplies the SDK at runtime; tests only need its translations.
vi.mock("@vetta-org/plugin-sdk", () => ({ definePlugin: (plugin: unknown) => plugin, useTranslation: () => ({ t }) }));

globalThis.ResizeObserver ??= class {
	observe() {}
	unobserve() {}
	disconnect() {}
};

afterEach(cleanup);
