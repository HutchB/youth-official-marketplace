import { useTranslation } from "@vetta-org/plugin-sdk";
import { useEffect, useState } from "react";
import { formatBytes, formatDuration } from "../../../domain/format-bytes";
import type { MediaItem, ToolInstall } from "../../../domain/media-info";
import type { PreviewController } from "../hooks/use-preview";
import { siteLabel } from "../../../domain/site-catalog";
import { SiteMonogram } from "../../../shared/components/site-monogram";
import { MediaPlayer } from "./media-player";

interface MediaPreviewCardProps {
  items: MediaItem[];
  activeIndex: number;
  selectedFormatId: string | null;
  ffmpegAvailable: boolean;
  canReplicate: boolean;
  replicating: boolean;
  preview: PreviewController;
  ffmpegInstall: ToolInstall | null;
  ffmpegBusy: boolean;
  starting: boolean;
  onSelectItem(index: number): void;
  onSelectFormat(formatId: string): void;
  onReplicate(): void;
  onStart(): void;
}

/** `upstream_405` / `hls_network_405` both end with the status the platform answered with. */
function statusOf(detail: string | null, failure: string | null): string | null {
  return /(\d{3})$/u.exec(detail ?? failure ?? "")?.[1] ?? null;
}

/**
 * Which sentence explains why no picture appeared. `detail` comes from the service probe, `failure`
 * from the player itself; a session that opened cleanly can still fail on the second segment.
 */
function blockedKey(detail: string | null, failure: string | null): string {
  const token = detail ?? failure ?? "";
  if (token === "drm") return "preview.blocked.drm";
  if (token === "empty_playlist") return "preview.blocked.empty";
  if (statusOf(detail, failure)) return "preview.blocked.rejected";
  if (token.startsWith("hls_") || token.startsWith("media_")) return "preview.playbackFailed";
  return "preview.blocked.unknown";
}

export function MediaPreviewCard({
  items,
  activeIndex,
  selectedFormatId,
  ffmpegAvailable,
  ffmpegInstall,
  preview,
  ffmpegBusy,
  starting,
  canReplicate,
  replicating,
  onReplicate,
  onSelectItem,
  onSelectFormat,
  onStart,
}: MediaPreviewCardProps) {
  const { t } = useTranslation();
  const [failure, setFailure] = useState<string | null>(null);
  // A new address deserves a clean slate, including when the user switches rendition.
  useEffect(() => setFailure(null), [preview.url]);
  const item = items[activeIndex];
  if (!item) return null;
  const selected = item.formats.find((format) => format.id === selectedFormatId) ?? null;
  // Selecting a two-stream rendition never blocks the download: the service fetches ffmpeg and
  // the panel waits for it, so this only decides which status line to show.
  const merging = selected?.needsFfmpeg === true;
  const preparing = merging && (!ffmpegAvailable || ffmpegBusy);
  const percent =
    ffmpegInstall && ffmpegInstall.totalBytes > 0
      ? Math.min(100, Math.max(0, Math.round((ffmpegInstall.receivedBytes / ffmpegInstall.totalBytes) * 100)))
      : 0;
  const duration = formatDuration(item.durationSeconds > 0 ? item.durationSeconds : null);

  return (
    <section className="mt-4 rounded-xl border border-border bg-card p-4">
      <div className="flex items-start gap-3">
        {item.thumbnailUrl ? (
          <div className="relative h-14 w-24 shrink-0 overflow-hidden rounded-lg bg-muted">
            <img src={item.thumbnailUrl} alt="" loading="lazy" className="size-full object-cover" />
            {duration ? (
              <span className="absolute bottom-1 right-1 rounded bg-black/70 px-1 py-px text-[10px] font-medium leading-tight text-white">
                {duration}
              </span>
            ) : null}
          </div>
        ) : (
          <SiteMonogram site={item.site} url={item.sourceUrl} />
        )}
        <div className="min-w-0 flex-1">
          <h3 className="line-clamp-2 text-sm font-medium leading-snug text-foreground">{item.title}</h3>
          <p className="mt-1 truncate text-[11px] text-muted-foreground">
            {siteLabel(item.site, item.sourceUrl, t("site.unknown"))} · {t(`kind.${item.kind}`)} ·{" "}
            {item.formats.length > 0
              ? t("preview.formatCount", { count: item.formats.length })
              : t("preview.metadataOnly")}
            {item.uploader ? ` · ${item.uploader}` : ""}
            {duration && !item.thumbnailUrl ? ` · ${duration}` : ""}
          </p>
        </div>
        {items.length > 1 ? (
          <select
            value={activeIndex}
            onChange={(event) => onSelectItem(Number(event.target.value))}
            className="h-7 rounded-md border border-border bg-background px-1.5 text-[11px] text-muted-foreground outline-none"
          >
            {items.map((candidate, index) => (
              <option key={candidate.id} value={index}>
                {index + 1} / {items.length} · {candidate.title.slice(0, 28)}
              </option>
            ))}
          </select>
        ) : null}
      </div>

      {!preview.playable || failure ? (
        <div className="mt-3 rounded-2xl border border-border bg-muted/40 px-3 py-2.5">
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            {t(blockedKey(preview.detail, failure), { status: statusOf(preview.detail, failure) ?? "?" })}
          </p>
          <button
            type="button"
            onClick={preview.retry}
            className="mt-1.5 text-[11px] font-medium text-primary hover:underline"
          >
            {t("preview.retry")}
          </button>
        </div>
      ) : preview.url ? (
        <div className="mt-3">
          <MediaPlayer
            url={preview.url}
            kind={preview.kind}
            poster={item.thumbnailUrl}
            label={selected ? `${selected.quality} · ${selected.ext}` : item.title}
            fullscreenLabel={t("preview.fullscreen")}
            onError={setFailure}
          />
        </div>
      ) : preview.loading ? (
        <div className="mt-3 flex h-24 items-center justify-center rounded-2xl border border-border bg-muted/40 text-[11px] text-muted-foreground">
          {t("preview.preparing")}
        </div>
      ) : preview.error ? (
        <div className="mt-3 rounded-2xl border border-border bg-muted/40 px-3 py-2">
          <p className="text-[11px] leading-relaxed text-muted-foreground">{t("preview.unavailable")}</p>
        </div>
      ) : null}

      {item.formats.length === 0 ? (
        <p className="mt-3 rounded-2xl border border-border bg-muted/40 px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">
          {t("preview.metadataNotice")}
        </p>
      ) : null}

      <div className="mt-3.5 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
        {item.formats.map((format) => {
          const active = format.id === selectedFormatId;
          return (
            <button
              key={format.id}
              type="button"
              onClick={() => onSelectFormat(format.id)}
              aria-pressed={active}
              className={`rounded-lg border px-2.5 py-1.5 text-left transition-colors ${
                active ? "border-primary/70 bg-primary/10" : "border-border hover:border-muted-foreground/40 hover:bg-accent"
              }`}
            >
              <span className="flex items-baseline justify-between gap-1">
                <span className={`block text-xs font-medium ${active ? "text-primary" : "text-foreground"}`}>
                  {format.quality}
                </span>
                {format.id === item.recommendedFormatId ? (
                  <span className="shrink-0 rounded bg-primary/15 px-1 text-[9px] font-semibold uppercase tracking-wide text-primary">
                    {t("preview.best")}
                  </span>
                ) : null}
              </span>
              <span className="mt-0.5 block truncate text-[10px] text-muted-foreground">
                {format.ext}
                {format.sizeBytes > 0 ? ` · ${formatBytes(format.sizeBytes)}` : ""}
                {format.needsFfmpeg ? " · ffmpeg" : ""}
              </span>
            </button>
          );
        })}
      </div>

      <div className="mt-3.5 flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          {preparing ? (
            <>
              <span className="icon-[solar--cpu-bolt-linear] size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span className="min-w-0 truncate text-[11px] text-muted-foreground">
                {ffmpegBusy && ffmpegInstall?.totalBytes
                  ? t("preview.ffmpegPreparing", { percent })
                  : t("preview.ffmpegAuto")}
              </span>
              {ffmpegBusy ? (
                <span className="h-1 w-14 shrink-0 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                  <span
                    className="block h-full rounded-full bg-primary transition-[width]"
                    style={{ width: `${percent}%` }}
                  />
                </span>
              ) : null}
            </>
          ) : (
            <p className="text-[11px] leading-relaxed text-muted-foreground">
              {merging ? t("preview.ffmpegNote") : selected ? t("preview.singlePart") : ""}
            </p>
          )}
        </div>
        {canReplicate ? (
          <button
            type="button"
            disabled={replicating}
            onClick={onReplicate}
            title={t("chat.replicate.hint")}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-border px-3 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-50"
          >
            <span
              className={`${replicating ? "icon-[solar--refresh-linear] animate-spin" : "icon-[solar--magic-stick-3-linear]"} size-3.5`}
              aria-hidden="true"
            />
            {t("action.replicate")}
          </button>
        ) : null}
        <button
          type="button"
          disabled={!selected || starting}
          onClick={onStart}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          <span
            className={`${starting ? "icon-[solar--refresh-linear] animate-spin" : "icon-[solar--download-minimalistic-linear]"} size-3.5`}
            aria-hidden="true"
          />
          {starting ? t("action.starting") : t("action.download")}
        </button>
      </div>
    </section>
  );
}
