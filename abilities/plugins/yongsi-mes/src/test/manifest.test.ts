import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { MES_SKILLS } from "../domain/skill-catalog.js";
import { DOMAIN_SKILL, MES_DOMAIN_ORDER } from "../domain/tool-catalog.js";

const ROOT = resolve(import.meta.dirname, "..", "..");

interface PluginManifest {
	id: string;
	name: string;
	icon?: string;
	permissions?: string[];
	network?: { allowedHosts?: string[] };
	agent?: {
		skillPaths?: string[];
		skillPresentation?: {
			skills?: Record<string, { defaultVisibility?: string; displayName?: string; displayDescription?: string }>;
		};
		agents?: Array<{ id: string; name: string; description?: string; avatar?: string; systemPromptPath?: string; abilities?: string }>;
	};
	guidingWords?: string[];
}

function readJson<T>(path: string): T {
	return JSON.parse(readFileSync(join(ROOT, path), "utf8")) as T;
}

function readLocale(locale: string): Record<string, string> {
	return readJson<Record<string, string>>(`locales/${locale}.json`);
}

function placeholders(value: unknown): string[] {
	const found = new Set<string>();
	const visit = (input: unknown): void => {
		if (typeof input === "string") {
			for (const match of input.matchAll(/%([a-zA-Z0-9_.-]+)%/g)) found.add(match[1] as string);
		} else if (Array.isArray(input)) {
			input.forEach(visit);
		} else if (input && typeof input === "object") {
			Object.values(input).forEach(visit);
		}
	};
	visit(value);
	return [...found];
}

function walkFiles(dir: string, out: string[] = []): string[] {
	for (const entry of readdirSync(dir)) {
		const full = join(dir, entry);
		if (statSync(full).isDirectory()) walkFiles(full, out);
		else if (/\.(ts|tsx)$/.test(entry)) out.push(full);
	}
	return out;
}

describe("yongsi-mes manifest", () => {
	const manifest = readJson<PluginManifest>("plugin.json");
	const zh = readLocale("zh");
	const en = readLocale("en");

	it("identifies the plugin and its declared resources", () => {
		expect(manifest.id).toBe("yongsi-mes");
		expect(manifest.name).toBe("%plugin.name%");
		expect(manifest.icon && existsSync(join(ROOT, manifest.icon))).toBe(true);
		expect(manifest.network?.allowedHosts?.length).toBeGreaterThan(0);
	});

	it("declares every permission the plugin uses", () => {
		const required = [
			"ui.slot.workspace-view",
			"ui.slot.ability-detail",
			"ui.slot.message",
			"shell.openExternal",
			"agent.tools.register",
			"agent.toolHandler.execute",
			"agent.skills.control",
			"network.fetch",
			"storage.read",
			"storage.write",
			"secrets.read",
			"secrets.write",
		];
		for (const permission of required) expect(manifest.permissions).toContain(permission);
	});

	it("ships every skill referenced by the domain map and skill presentation", () => {
		const skillDirs = new Set(readdirSync(join(ROOT, "agent/skills")));
		for (const skill of new Set(Object.values(DOMAIN_SKILL))) expect(skillDirs).toContain(skill);
		for (const skill of Object.keys(manifest.agent?.skillPresentation?.skills ?? {})) expect(skillDirs).toContain(skill);
		for (const skill of skillDirs) {
			const content = readFileSync(join(ROOT, "agent/skills", skill, "SKILL.md"), "utf8");
			expect(content).toMatch(new RegExp(`^---\\nname: ${skill}\\n`));
			expect(content).toMatch(/\ndescription: \S/);
		}
	});

	it("keeps the workbench skill catalog aligned with agent/skills and skillPresentation", () => {
		const skillDirs = new Set(readdirSync(join(ROOT, "agent/skills")));
		expect(new Set(MES_SKILLS.map((skill) => skill.id))).toEqual(skillDirs);
		const overrides = manifest.agent?.skillPresentation?.skills ?? {};
		expect(MES_SKILLS.filter((skill) => skill.visible).map((skill) => skill.id)).toEqual(["mes-public"]);
		for (const skill of MES_SKILLS) {
			expect(overrides[skill.id]?.defaultVisibility === "visible", skill.id).toBe(skill.visible);
		}
	});

	it("has bilingual names, descriptions and step labels for every playbook in the catalog", () => {
		for (const skill of MES_SKILLS) {
			for (const suffix of ["name", "desc"]) {
				const key = `skills.${skill.key}.${suffix}`;
				expect(zh[key], `zh missing ${key}`).toBeTruthy();
				expect(en[key], `en missing ${key}`).toBeTruthy();
			}
			for (const step of skill.steps) {
				const key = `skills.step.${step}`;
				expect(zh[key], `zh missing ${key}`).toBeTruthy();
				expect(en[key], `en missing ${key}`).toBeTruthy();
			}
		}
	});

	it("ships every tool named in the MCP 1.8.0 skill frontmatters or maps it through the plugin's own entry tools", () => {
		const mcpTools = new Set([
			"approval_write",
			"arrival_notice_query",
			"arrival_write",
			"bom_query",
			"bom_write",
			"cal_query",
			"cal_write",
			"check_login",
			"demand_write",
			"dv_query",
			"dv_write",
			"feedback_query",
			"feedback_write",
			"get_barcode_url",
			"get_item_recpt_print_data",
			"get_production_order_full",
			"get_server_info",
			"get_task_feedback",
			"intent_order_write",
			"issue_write",
			"item_query",
			"item_recpt_write",
			"list_batch",
			"list_roll",
			"list_stock_alarm",
			"list_storage",
			"list_transaction",
			"list_unit_measure",
			"md_write",
			"message_query",
			"message_write",
			"misc_doc_write",
			"org_query",
			"outsource_write",
			"partner_query",
			"partner_write",
			"pending_query",
			"prep_notice_query",
			"prep_notice_write",
			"product_recpt_write",
			"production_order_query",
			"production_order_write",
			"purchase_order_write",
			"purchase_query",
			"qc_base_query",
			"qc_base_write",
			"qc_doc_query",
			"qc_doc_write",
			"query_stock",
			"refund_write",
			"requisition_write",
			"route_query",
			"route_write",
			"rt_issue_write",
			"rt_vendor_query",
			"rt_vendor_write",
			"sales_order_query",
			"sales_order_write",
			"sales_refund_query",
			"shortage_to_requisition",
			"storage_write",
			"system_query",
			"task_query",
			"task_write",
			"trace_workorder",
			"vendor_cert_write",
			"wm_doc_query",
			"workorder_query",
			"workorder_write",
		]);
		expect(mcpTools.size).toBe(69);
		for (const skill of MES_SKILLS) {
			for (const tool of skill.writeTools) {
				expect(mcpTools.has(tool), `${skill.id} lists unknown write tool ${tool}`).toBe(true);
			}
		}
		// 已下线的报表/看板工具不再出现在技能目录或工具映射里
		for (const retired of [
			"home_summary",
			"sales_board_query",
			"purchase_board_query",
			"stock_daily_query",
			"transaction_statistics",
			"list_sn",
			"stocktaking_query",
		]) {
			expect(mcpTools).not.toContain(retired);
		}
	});

	it("presents the visible skill in the host command palette under the plugin identity", () => {
		// 斜杠命令面板等宿主入口按 skillPresentation 的展示名显示；对外入口必须用插件名，
		// 不能露出技能包标题（如「公共事务（…）」）。
		const presented = manifest.agent?.skillPresentation?.skills?.["mes-public"];
		expect(presented?.displayName).toBe("%plugin.name%");
		expect(presented?.displayDescription).toBe("%plugin.description%");
	});

	it("no longer declares the retired specialist agent; its working rules live in the visible skill", () => {
		// 智能体档案已从宿主下线（ADR-0186）：清单不再声明 agent.agents，人设与纪律写进可见技能。
		expect(manifest.agent?.agents).toBeUndefined();
		expect(existsSync(join(ROOT, "agent/agents"))).toBe(false);
		expect(existsSync(join(ROOT, "agent/avatars"))).toBe(false);
		expect(zh["agent.assistant.name"]).toBeUndefined();
		expect(en["agent.assistant.name"]).toBeUndefined();
		const skill = readFileSync(join(ROOT, "agent/skills/mes-public/SKILL.md"), "utf8");
		expect(skill).toContain("先查后写");
		expect(skill).toContain("复述再确认");
		expect(skill).toContain("confirm=true");
	});

	it("resolves every %key% placeholder in plugin.json from both locales", () => {
		for (const key of placeholders(manifest)) {
			expect(zh[key], `zh missing ${key}`).toBeTruthy();
			expect(en[key], `en missing ${key}`).toBeTruthy();
		}
	});

	it("keeps zh and en locale catalogs in sync", () => {
		expect(Object.keys(en).sort()).toEqual(Object.keys(zh).sort());
	});

	it("has locale labels for every business domain", () => {
		for (const domain of MES_DOMAIN_ORDER) {
			expect(zh[`domains.${domain}`], `zh missing domains.${domain}`).toBeTruthy();
			expect(en[`domains.${domain}`], `en missing domains.${domain}`).toBeTruthy();
		}
	});

	it("has locale entries for every static t(\"…\") key used in src", () => {
		const missing: string[] = [];
		for (const file of walkFiles(join(ROOT, "src"))) {
			if (file.includes(`${sep()}test${sep()}`)) continue;
			const source = readFileSync(file, "utf8");
			for (const match of source.matchAll(/\bt\("([a-zA-Z0-9_.-]+)"/g)) {
				const key = match[1] as string;
				if (!(key in zh)) missing.push(`${key} (${file.slice(ROOT.length + 1)})`);
			}
		}
		expect(missing).toEqual([]);
	});

	it("keeps ability.json identity and referenced detail files consistent", () => {
		const ability = readJson<{
			slug: string;
			type: string;
			version: string;
			icon?: string;
			detail: { path?: string; i18n?: { zh?: { path?: string } } };
		}>("ability.json");
		expect(ability.slug).toBe(manifest.id);
		expect(ability.type).toBe("plugin");
		expect(ability.version).toBe(readJson<{ version: string }>("plugin.json").version);
		if (ability.icon) expect(existsSync(join(ROOT, ability.icon))).toBe(true);
		for (const path of [ability.detail.path, ability.detail.i18n?.zh?.path]) {
			if (path) expect(existsSync(join(ROOT, path)), `missing ${path}`).toBe(true);
		}
	});
});

function sep(): string {
	return process.platform === "win32" ? "\\" : "/";
}
