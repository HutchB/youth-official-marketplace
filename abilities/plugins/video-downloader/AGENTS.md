# Working in this plugin

This directory is one plugin project. `plugin.json` is the contract: the panel renderer, the
managed service and the Agent MCP endpoint are all declared there, and the marketplace CLI
acts on the nearest `plugin.json`.

Detail blocks live in `assets/` and `ability.json` points at `assets/detail.json`. The published
package carries `dist/`, `locales/`, `assets/`, `service/` and a few root files, but not a root
`detail.json`, so a root path would show up in the store and be missing once installed.

## Map

```text
src/index.tsx                      assembly only: slots + activation
src/runtime.ts                     install/start the managed runtime, verify digests
src/runtime-contract.ts            the SDK surface this plugin relies on
src/plugin-ids.ts                  service / slot ids in one place
src/style.css                      Tailwind entry; the only place theme tokens are mapped
src/domain/                        pure logic: media shape, byte/ETA formatting, task state, site labels
src/services/downloader-api.ts     typed wrapper over the service HTTP API
src/features/downloader/           the workspace view: URL entry, preview, queue
src/features/settings/             the inline settings panel
src/features/connection/           the ability-detail status slot
src/shared/components/             presentational primitives used by more than one feature
service/src/                       the managed service (http, ytdlp, tools, media, tasks, mcp)
assets/                            icons plus the detail blocks that ship inside the package
docs/panel-design.md               why the panel looks the way it does, and the research behind it
src/test/                          panel-side pure logic suites
```

Rules that this project follows:

- `index.tsx` assembles, it does not implement. No `ui.tsx` / `utils.ts` catch-alls.
- Components that React renders live under a `components/` directory; one exported component
  per file, named after the file.
- Panel styling uses host tokens (`bg-card`, `text-muted-foreground`, `border-border`, …).
  Never hardcode a colour; the plugin CSS is scoped to `[data-vetta-plugin-root]`.
- `registerWorkspaceView` wants an Iconify **class string**, and the class has to be generated
  by this plugin's own CSS (`@plugin "@iconify/tailwind4"` plus `@iconify-json/solar`). A
  missing icon set fails silently with an empty nav glyph.
- Errors reach the user through `ctx.ui.notify({ message, error })`; the panel additionally
  keeps an inline message where the action happened.

## Service rules

- No runtime dependencies. `tsc` output is the shipped artifact, so the zip stays small.
- Every path the service writes must be relative to `VETTA_SERVICE_DATA_DIR`; the working
  directory of a download is per-task and removed when the task settles.
- `needsFfmpeg` means "this rendition cannot be produced without ffmpeg" — today that is
  `hasVideo && !hasAudio`, because yt-dlp only exposes such a rendition as separate streams.
- Nothing is installed by the user. The service provisions `yt-dlp` on boot and ffmpeg when a
  merge needs it; a request that arrives too early answers `engine_preparing` instead of waiting.
- Agent tool descriptions stay English and factual; user-facing copy stays in `locales/`.

## Verify

```bash
npm run check
npm test
npm run build
npm run package:service   # prints the service archive digest (npm run build writes it into plugin.json)
```

Version bumps: content changes to the service or panel require a plugin version bump and a
rebuilt service digest. Display-only changes (README, detail blocks) do not.

Shipping the runtime: nothing to ship. `npm run build` compiles `service/`, packs it into a
deterministic zip and inlines it as base64 in the panel bundle, and rewrites the six
`plugin.json` `sha256` declarations from those bytes. `ctx.services.install` receives the string
directly, so there is no download URL, no `runtime-lock.json`, and no second release asset to
create before a version goes out. `release/` only ever holds the `.vettapkg` that CI publishes.
