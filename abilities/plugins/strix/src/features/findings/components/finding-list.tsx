/**
 * Findings of the selected assessment, one compact row per finding.
 *
 * Upstream's sidebar list shows severity and title, with the detail of the
 * selected entry (view.go:vulnerabilitiesView). The box is narrow, so the detail
 * stays behind a disclosure instead of pushing the rows apart.
 */

import { useState } from "react";
import type { StrixFinding } from "../../../runtime-contract";
import { normalizeSeverity, severityTone, sortBySeverity } from "../../../shared/formatters/severity";

export interface FindingListProps {
	t: (key: string) => string;
	findings: readonly StrixFinding[];
	runStatus?: string;
}

function FindingRow({ t, finding }: { t: (key: string) => string; finding: StrixFinding }): React.ReactElement {
	const [open, setOpen] = useState(false);
	const severity = normalizeSeverity(finding.severity);
	const where = finding.code_locations?.[0];
	const location = where?.file ? `${where.file}${where.start_line ? `:${where.start_line}` : ""}` : finding.target;

	return (
		<li className="youth-strix-finding" data-open={open ? "yes" : "no"}>
			<button type="button" className="youth-strix-finding-row" onClick={() => setOpen((value) => !value)}>
				<span className={`youth-strix-severity ${severityTone(finding.severity)}`}>
					<span className="youth-strix-severity-dot" />
					{t(`severity.${severity}`)}
				</span>
				<span className="youth-strix-finding-title" title={finding.title}>
					{finding.title || t("finding.untitled")}
				</span>
				<span className="youth-strix-tool-chevron">{open ? "▾" : "▸"}</span>
			</button>
			{open ? (
				<div className="youth-strix-finding-detail">
					{location ? <p className="youth-strix-dim youth-strix-mono">{location}</p> : null}
					{finding.description || finding.impact ? <p>{finding.description || finding.impact}</p> : null}
					{finding.cvss !== undefined || finding.cwe || finding.cve ? (
						<p className="youth-strix-finding-facts">
							{finding.cvss !== undefined ? <span>CVSS {String(finding.cvss)}</span> : null}
							{finding.cwe ? <span>{finding.cwe}</span> : null}
							{finding.cve ? <span>{finding.cve}</span> : null}
							{finding.confidence ? <span>{finding.confidence}</span> : null}
						</p>
					) : null}
					{finding.poc_description ? (
						<>
							<p className="youth-strix-detail-label">{t("finding.poc")}</p>
							<p>{finding.poc_description}</p>
						</>
					) : null}
					{finding.evidence ? <pre className="youth-strix-evidence">{finding.evidence}</pre> : null}
					{finding.technical_analysis ? (
						<>
							<p className="youth-strix-detail-label">{t("finding.analysis")}</p>
							<p>{finding.technical_analysis}</p>
						</>
					) : null}
					{finding.remediation_steps ? (
						<>
							<p className="youth-strix-detail-label">{t("finding.remediation")}</p>
							<p>{finding.remediation_steps}</p>
						</>
					) : null}
				</div>
			) : null}
		</li>
	);
}

export function FindingList({ t, findings, runStatus }: FindingListProps): React.ReactElement {
	if (!findings.length) {
		const scanned = runStatus === "completed" || runStatus === "stopped";
		return <p className="youth-strix-dim">{scanned ? t("findings.noneFound") : t("findings.notScanned")}</p>;
	}
	return (
		<ul className="youth-strix-findings">
			{sortBySeverity(findings).map((finding, index) => (
				<FindingRow key={finding.id ?? `${finding.title ?? "finding"}-${index}`} t={t} finding={finding} />
			))}
		</ul>
	);
}
