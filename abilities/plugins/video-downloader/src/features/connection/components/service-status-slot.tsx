import { useEffect, useState } from "react";
import { useTranslation } from "@vetta-org/plugin-sdk";
import { toolCapability } from "../../../domain/capabilities";
import type { Capabilities } from "../../../domain/media-info";
import type { ManagedPluginContext } from "../../../runtime-contract";
import { createDownloaderApi } from "../../../services/downloader-api";

function StatusRow({
  label,
  available,
  version,
  preparing,
}: {
  label: string;
  available: boolean;
  version: string | null;
  preparing?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex items-center justify-between gap-3 py-1.5">
      <span className="text-xs text-foreground">{label}</span>
      <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
        <span
          className={`size-1.5 rounded-full ${available ? "bg-primary" : preparing ? "bg-muted-foreground/60" : "bg-destructive"}`}
          aria-hidden="true"
        />
        {available ? (version ?? "—") : preparing ? t("status.preparing") : "—"}
      </span>
    </div>
  );
}

/** Rendered inside the ability detail page: engine availability without leaving the catalog. */
export function ServiceStatusSlot({ ctx }: { ctx: ManagedPluginContext }) {
  const { t } = useTranslation();
  const [capabilities, setCapabilities] = useState<Capabilities | null>(null);
  const ytdlp = toolCapability(capabilities, "ytdlp");
  const ffmpeg = toolCapability(capabilities, "ffmpeg");
  const [error, setError] = useState<string | null>(null);

  async function load(refresh: boolean): Promise<void> {
    try {
      setCapabilities(await createDownloaderApi(ctx).capabilities(refresh));
      setError(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  }

  useEffect(() => {
    void load(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-1.5 rounded-xl border border-border bg-card p-2">
      <div className="rounded-lg border border-border/60 bg-background/40 px-3">
        <StatusRow label={t("status.engine")} available={ytdlp.available} version={ytdlp.version} preparing />
      </div>
      <div className="rounded-lg border border-border/60 bg-background/40 px-3">
        <StatusRow label="ffmpeg" available={ffmpeg.available} version={ffmpeg.version} preparing />
      </div>
      <div className="rounded-lg border border-border/60 bg-background/40 px-3">
        <p className="py-2 text-[11px] leading-relaxed text-muted-foreground">
          {error ?? (ffmpeg.available ? t("status.ffmpegReadyHint") : t("status.ffmpegMissingHint"))}
        </p>
        <div className="flex justify-end pb-2">
          <button
            type="button"
            onClick={() => void load(true)}
            className="inline-flex h-7 items-center gap-1.5 rounded-md border border-border px-2 text-[11px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <span className="icon-[solar--refresh-linear] size-3" aria-hidden="true" />
            {t("settings.refresh")}
          </button>
        </div>
      </div>
    </div>
  );
}
