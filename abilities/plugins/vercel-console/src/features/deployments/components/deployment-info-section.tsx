import { useTranslation } from "@vetta-org/plugin-sdk";
import type { ReactElement, ReactNode } from "react";
import type { Deployment, Project } from "../../../domain/vercel-types";
import { SectionHeading } from "../../../shared/components/section-heading";
import { formatDateTime } from "../../../shared/formatters/local-time";
import { environmentLabel } from "../services/deployment-text";

function Field({ name, children }: { name: string; children: ReactNode }): ReactElement | null {
	if (children === null || children === undefined || children === "") return null;
	return (
		<div className="flex gap-4 py-1.5">
			<dt className="w-28 shrink-0 text-muted-foreground">{name}</dt>
			<dd className="min-w-0 flex-1 whitespace-pre-line text-foreground/90 [overflow-wrap:anywhere]">{children}</dd>
		</div>
	);
}

export function DeploymentInfoSection({
	deployment,
	project,
}: {
	deployment: Deployment;
	project: Project | null;
}): ReactElement {
	const { t, locale } = useTranslation();
	const { commit } = deployment;
	return (
		<div className="flex h-full flex-col gap-6 overflow-y-auto px-4 pb-6 pt-2 text-[12.5px]">
			<section>
				<SectionHeading title={t("info.deployment")} />
				<dl className="pt-1">
					<Field name={t("info.id")}>
						<span className="font-mono text-[11.5px]">{deployment.id}</span>
					</Field>
					<Field name={t("info.environment")}>{environmentLabel(deployment.target, t)}</Field>
					<Field name={t("info.created")}>{formatDateTime(deployment.createdAt, locale)}</Field>
					<Field name={t("info.creator")}>{deployment.creator}</Field>
					<Field name={t("info.repository")}>{commit?.repository}</Field>
					<Field name={t("info.branch")}>{commit?.branch}</Field>
					<Field name={t("info.commit")}>
						{commit?.sha ? <span className="font-mono text-[11.5px]">{commit.sha.slice(0, 12)}</span> : null}
					</Field>
					<Field name={t("info.message")}>{commit?.message}</Field>
				</dl>
			</section>
			{project ? (
				<section>
					<SectionHeading title={t("info.project")} />
					<dl className="pt-1">
						<Field name={t("info.framework")}>{project.framework}</Field>
						<Field name={t("info.root")}>{project.rootDirectory}</Field>
						<Field name="Node.js">{project.nodeVersion}</Field>
						<Field name={t("info.productionBranch")}>{project.productionBranch}</Field>
						<Field name={t("info.domains")}>{project.production?.domains.join("\n")}</Field>
					</dl>
				</section>
			) : null}
			{project ? (
				<section>
					<SectionHeading title={t("info.variables")} count={project.variables.length} />
					<p className="py-1.5 text-[11.5px] text-muted-foreground">{t("info.variablesNote")}</p>
					<ul>
						{project.variables.map((variable, index) => (
							// biome-ignore lint/suspicious/noArrayIndexKey: the same name can exist once per environment.
							<li key={`${variable.key}-${index}`} className="flex gap-4 py-1">
								<span className="min-w-0 flex-1 font-mono text-[11.5px] [overflow-wrap:anywhere]">{variable.key}</span>
								<span className="shrink-0 text-[11.5px] text-muted-foreground">
									{variable.targets
										.map((target) => environmentLabel(target === "preview" ? null : target, t))
										.join(" · ")}
								</span>
							</li>
						))}
					</ul>
				</section>
			) : null}
		</div>
	);
}
