/**
 * 面板「清单」页：组件（导出与否）、权限（保护级别）与 SDK 版本。
 *
 * 归并逻辑在 `domain/android/manifest-model.ts`，这一页只排表格与给权限分色。
 */

import { useTranslation } from "@vetta-org/plugin-sdk";
import { useMemo } from "react";
import { permissionLevel } from "../../../../domain/android/permission-risk";
import { AiButton } from "../shell/ai-button";
import { Card } from "../shell/card";
import { DataTable, type DataTableRow } from "../shell/data-table";
import { EmptyState } from "../shell/empty-state";
import { PageHeader } from "../shell/page-header";
import { Tag, type TagTone } from "../shell/tag";
import { sectionRows } from "../../sections";
import type { PageProps } from "./overview";

const LEVEL_TONE: Record<ReturnType<typeof permissionLevel>, TagTone> = {
	dangerous: "high",
	special: "medium",
	normal: "neutral",
	custom: "low",
};

/** 清单页：权限按运行时风险分级，组件标出对外暴露的那些。 */
export function ManifestPage({ model, embedded = false }: PageProps & { embedded?: boolean }) {
	const { t } = useTranslation();
	const report = model.report;
	const busy = model.chat.sending;

	const permissions = useMemo(() => sectionRows(report, "permissions"), [report]);
	const components = useMemo(() => sectionRows(report, "components"), [report]);

	if (!report) {
		return (
			<>
				<PageHeader title={t("page.manifest.title")} description={t("page.manifest.lead")} />
				{/* 空态必须带下一步：这一页没有载入入口，用户只能自己回去找样本页。 */}
				<div className="fb-page">
					<EmptyState
						icon="clipboard"
						title={t("empty.noReport.title")}
						body={t("empty.noReport.body")}
						action={
							<button
								type="button"
								onClick={() => model.go("samples")}
								className="rounded-md border border-line-subtle px-2.5 py-1 text-[11.5px] text-text-2 transition-colors hover:bg-surface-hover hover:text-text"
							>
								{t("empty.goSamples")}
							</button>
						}
					/>
				</div>
			</>
		);
	}

	const permissionRows: DataTableRow[] = permissions.map(row => {
		const level = permissionLevel(row.label);
		return {
			key: row.label,
			cells: [row.label, <Tag key="level" tone={LEVEL_TONE[level]}>{t(`permission.${level}`)}</Tag>, row.value],
		};
	});

	const componentRows: DataTableRow[] = components.map(row => {
		const exported = row.value.includes("exported");
		return {
			key: row.label,
			cells: [row.label, <Tag key="exposure" tone={exported ? "medium" : "neutral"}>{exported ? t("manifest.exported") : t("manifest.internal")}</Tag>, row.value],
		};
	});

	return (
		<>
			{embedded ? null : (
				<PageHeader
				title={t("page.manifest.title")}
				description={t("page.manifest.lead")}
				actions={
					<>
						<AiButton label={t("ai.permissions")} onClick={() => model.ask("permissions")} busy={busy} />
						<button
							type="button"
							onClick={() => model.exportReport("markdown")}
							className="rounded border border-line-subtle px-2 py-1 text-[11.5px] text-text-2 transition-colors hover:bg-surface-hover hover:text-text"
						>
							{t("manifest.export")}
						</button>
					</>
				}
				/>
			)}
			<div className="fb-page">
				<Card title={t("manifest.permissions")} bodyClassName="px-1 py-1">
					<DataTable
						columns={[t("manifest.col.permission"), t("manifest.col.level"), t("manifest.col.note")]}
						rows={permissionRows}
						mono={[true, false, false]}
						empty={t("manifest.noPermissions")}
					/>
				</Card>

				<Card title={t("manifest.components")} bodyClassName="px-1 py-1">
					<DataTable
						columns={[t("manifest.col.component"), t("manifest.col.exposure"), t("manifest.col.detail")]}
						rows={componentRows}
						mono={[true, false, false]}
						empty={t("manifest.noComponents")}
					/>
				</Card>

				<Card title={t("manifest.notes")} bodyClassName="p-3.5">
					<ul className="space-y-1.5 text-[10.5px] leading-relaxed text-text-3">
						<li>
							{t("manifest.note.axml")}
						</li>
						{report.limits.map(limit => (
							<li key={limit} className="text-text-4">
								· {limit}
							</li>
						))}
					</ul>
				</Card>
			</div>
		</>
	);
}
