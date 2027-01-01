export const PLUGIN_ID = "vercel-console";
export const WORKSPACE_VIEW_ID = "vercel";
export const PROJECT_TAB_ID = "project";
export const APPROVAL_CARD_TYPE = "vercel-console:approval";
/** Id of the CLI declared in plugin.json. */
export const CLI_PROVIDER_ID = "vercel";
/** Oldest CLI this plugin was checked against. */
export const MINIMUM_CLI_MAJOR = 54;

export const WORKSPACE_TABS = ["deployments", "projects", "operations"] as const;
export type WorkspaceTab = (typeof WORKSPACE_TABS)[number];
