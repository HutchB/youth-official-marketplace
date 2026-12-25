import type { PluginNotifyOptions } from "@vetta-org/plugin-sdk";
import { useTranslation } from "@vetta-org/plugin-sdk";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@vetta-org/ui";
import { useEffect, useMemo, useRef, useState } from "react";
import type { HtmlOpenWithApi, HtmlOpenWithAppsState, HtmlOpenWithTarget } from "../../../domain/html-open-with";
import { HTML_HEADER_BUTTON_CLASS } from "./header-button-class";

function matchesQuery(app: { name: string }, query: string): boolean {
    return app.name.toLocaleLowerCase().includes(query);
}

/**
 * 「打开方式」按钮与菜单：与右侧活动面板的文件预览同一套行为和文案结构——
 * 搜索、系统默认应用、`.html` 关联应用列表、系统原生「选择其他应用…」。
 *
 * 应用列表只在首次展开时枚举并缓存；失败不阻塞默认打开，错误按宿主规范上报。
 */
export function HtmlOpenWithMenu({
    documentTitle,
    srcDoc,
    api,
    notify,
}: {
    documentTitle?: string;
    srcDoc: string | null;
    api: HtmlOpenWithApi;
    notify: (options: PluginNotifyOptions) => void;
}) {
    const { t } = useTranslation();
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState("");
    const [appsState, setAppsState] = useState<HtmlOpenWithAppsState | null>(null);
    const [loading, setLoading] = useState(false);
    const requested = useRef(false);
    const mounted = useRef(true);

    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);

    useEffect(() => {
        if (!open) {
            setQuery("");
            return;
        }
        if (requested.current) return;
        requested.current = true;
        setLoading(true);
        void api
            .listApps()
            .then((state) => {
                if (mounted.current) setAppsState(state);
            })
            .catch((error: unknown) => {
                requested.current = false;
                if (!mounted.current) return;
                setAppsState({ supported: false, apps: [] });
                notify({ message: t("html.openWithLoadFailed"), error });
            })
            .finally(() => {
                if (mounted.current) setLoading(false);
            });
    }, [open, api, notify, t]);

    const apps = appsState?.apps ?? [];
    const normalizedQuery = query.trim().toLocaleLowerCase();
    const filteredApps = useMemo(
        () => (normalizedQuery ? apps.filter((app) => matchesQuery(app, normalizedQuery)) : apps),
        [apps, normalizedQuery],
    );
    const hasAppSection = loading || apps.length > 0;

    const run = (target?: HtmlOpenWithTarget) => {
        if (!srcDoc) return;
        setOpen(false);
        const title = documentTitle?.trim() ? documentTitle : undefined;
        void api
            .open(srcDoc, {
                ...(title ? { title } : {}),
                ...(target && target !== "default" ? { openWith: target } : {}),
            })
            .catch((error: unknown) => notify({ message: t("html.openFailed"), error }));
    };

    return (
        <DropdownMenu
            open={open}
            onOpenChange={(next) => {
                setOpen(next);
            }}
        >
            <DropdownMenuTrigger asChild>
                <button
                    type="button"
                    title={t("html.openWith")}
                    aria-label={t("html.openWith")}
                    disabled={!srcDoc}
                    className={HTML_HEADER_BUTTON_CLASS}
                >
                    <span aria-hidden="true" className="icon-[solar--global-linear] size-4" />
                </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
                align="end"
                className="w-[240px] max-h-[min(420px,var(--radix-dropdown-menu-content-available-height))] overflow-y-auto"
            >
                {hasAppSection ? (
                    <div className="px-1 pb-1">
                        <input
                            type="text"
                            value={query}
                            placeholder={t("html.openWithSearch")}
                            aria-label={t("html.openWithSearch")}
                            autoFocus
                            onChange={(event) => setQuery(event.target.value)}
                            onKeyDown={(event) => {
                                // Radix 菜单会接管方向键/字符做 typeahead；搜索框里只放行 Escape。
                                if (event.key !== "Escape") event.stopPropagation();
                            }}
                            className="h-7 w-full rounded-md border border-border/60 bg-transparent px-2 text-[12px] text-foreground outline-none placeholder:text-muted-foreground/60 focus:border-border"
                        />
                    </div>
                ) : null}
                <DropdownMenuItem disabled={!srcDoc} onSelect={() => run()}>
                    <span aria-hidden="true" className="icon-[solar--square-top-up-linear] size-3.5 shrink-0" />
                    <span className="truncate">{t("html.openWithDefault")}</span>
                </DropdownMenuItem>
                {loading ? (
                    <DropdownMenuItem disabled>
                        <span aria-hidden="true" className="icon-[solar--refresh-linear] size-3.5 shrink-0 animate-spin" />
                        <span className="truncate">{t("html.openWithLoading")}</span>
                    </DropdownMenuItem>
                ) : null}
                {!loading && filteredApps.length > 0 ? (
                    <>
                        <DropdownMenuSeparator />
                        {filteredApps.map((app) => (
                            <DropdownMenuItem key={app.id} onSelect={() => run({ appId: app.id })}>
                                {app.icon ? (
                                    <img
                                        src={app.icon}
                                        alt=""
                                        className="size-4 shrink-0 object-contain"
                                        draggable={false}
                                    />
                                ) : (
                                    <span aria-hidden="true" className="icon-[solar--widget-2-linear] size-3.5 shrink-0" />
                                )}
                                <span className="truncate">{app.name}</span>
                            </DropdownMenuItem>
                        ))}
                    </>
                ) : null}
                {!loading && normalizedQuery && filteredApps.length === 0 ? (
                    <DropdownMenuItem disabled>
                        <span aria-hidden="true" className="icon-[solar--magnifier-linear] size-3.5 shrink-0" />
                        <span className="truncate">{t("html.openWithNoMatches")}</span>
                    </DropdownMenuItem>
                ) : null}
                {appsState?.supported ? (
                    <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onSelect={() => run("choose")}>
                            <span aria-hidden="true" className="icon-[solar--menu-dots-linear] size-3.5 shrink-0" />
                            <span className="truncate">{t("html.openWithChoose")}</span>
                        </DropdownMenuItem>
                    </>
                ) : null}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}