# Reply Enhancement

A compact capsule in the status row above the input: how fast the model is writing (tok/s) and this
turn's token count, sharing the row with todos, commands and subagents. Click it to open a floating
details popover above the input with the live trend, first-token latency, call and turn averages,
token counts and a copyable source list. Sources stay inside that popover so the collapsed capsule
never widens.

No account, no key, no configuration. The plugin asks for four permissions and nothing else:
`ui.slot.turn-card` (the composer status capsule), `agent.session.read` (conversation events and the
generation metrics), `shell.openExternal` (opening a source) and `network.fetch` (site icons).

The capsule is registered with the optional `placement: "composer-status"` turn-card field. A host
that predates that field ignores it and falls back to the message-list footer; the manifest stays at
`pluginApiVersion: ^2.12.0`, the tier `useGenerationMetrics` needs.

## Where the numbers come from

**The host computes them; the plugin only renders them.** `useGenerationMetrics()` from
`@vetta-org/plugin-sdk` is a `useSyncExternalStore` over the host's own metrics hub
(`renderer/domains/plugins/runtime/plugin-generation-metrics.ts`). Timestamps come from the runtime
rather than from when the plugin happened to receive an event, and token counts come from the usage
the provider reports — so this plugin, the host's own UI and any other plugin all read the same
figure.

Because the hook is exported by the host's SDK module (`Plugin API ^2.12.0`), the manifest declares
exactly that tier: on an older host the plugin refuses to install with a version error instead of
failing to load. `agent.session.read` already covers the metrics (`agent.session.metrics` is only
needed by plugins that do not read the conversation), so no extra permission is requested.

| Reading | Source field | Honesty |
| --- | --- | --- |
| Live speed (last 2 s) | `call.recentTokensPerSecond` | always an estimate, rendered with `≈` |
| Call average | `call.tokensPerSecond` | real once the call ends; `null` while generating |
| Turn average | `turn.tokensPerSecond` | real; `generationMs` excludes tool execution |
| First-token latency | `call.timeToFirstTokenMs` | measured by the runtime |
| Output tokens, turn total | `turn.outputTokens` | provider usage, estimated (`≈`) until the call ends |
| Token breakdown (input / cache read / cache write / output) | `call.usage` | provider-reported; `null` until it arrives |
| Model calls this turn | `turn.modelCalls` | real turn identity |
| Model name | `call.model.id` | real |

Two rules the display follows, straight from the host's documented semantics:

- **Never show 0 where there is no value.** `supported: false` (no active conversation, team
  conversations) hides the capsule instead of printing zeros; a missing number is `—`.
- **Mark what is estimated.** Anything derived from streamed text while a call runs is rendered with
  `≈`, and the hero figure in the popover switches back to the exact value the moment `estimated`
  clears.

The trend chart is sampled from `call.recentTokensPerSecond` on each host push (about every 250 ms
while generating, including when the model stalls, which is what makes a stall visible). `null` — not
0 — is the "no sample" value, so the line does not turn into a flat line at the bottom. The x-axis
uses the observed span (capped to a 30 s window) so a 5-second reply is not squeezed into one sixth of
the width, and the y-axis has a floor of 10 tok/s so a nearly idle window still has a readable scale.

The capsule itself is quieter than the raw 250 ms stream: while generating, the live speed is
smoothed and committed at most every 500 ms (`src/domain/speed-smoothing.ts`), the speed and token
slots keep compact minimum widths, and the collapsed capsule shows only the speed icon, speed and a
compact token count (`≈1.4k`; the `tok`/`token` unit stays in the tooltip and popover). The token
slot is omitted until the turn has output tokens, so a waiting capsule does not reserve empty width.
Phase text lives in the tooltip and popover, not in the capsule.
The sources subscription is mounted only while the details popover is open, so while text streams
the capsule does not re-render or rescan links on every conversation update. The popover still shows
every sample in the trend chart and exact settled values when the turn ends.

`src/features/turn-summary/hooks/use-speed-history.ts` samples; `src/features/speed-details/` renders
the speed tab; `src/features/hud-details/` is the floating popover shell. `src/domain/` holds only
what is host-agnostic: the readout state machine and link extraction.

## When the capsule does not appear

Check in this order:

1. The renderer console for `[generation-speed] conversation events unavailable` — the sources tab
   needs `agent.session.read`; the speed capsule does not depend on it.
2. Whether an element with `data-vetta-plugin-turn-card` / `data-speed-capsule` exists in the status
   row above the input. Absent means the host did not mount the card (`ui.slot.turn-card` not granted,
   or a view that disables it); on hosts without `placement` support the capsule falls back to the
   message-list footer instead.
3. Whether `useGenerationMetrics()` returns `supported: true`. Team conversations and conversations
   with no active session return `false` by design, and the capsule stays hidden.
4. Whether `call` is `null`: before the first model call of a conversation there is nothing to show.

Speed never reads your prompts: it is derived from the text the model streams back. Sources come from
links in that reply plus URLs the turn's tools opened.

## Files

```text
src/
  index.tsx                          activation: composer-status turn card + conversation events (sources only)
  domain/
    speed-readout.ts                 snapshot → one readout state
    speed-smoothing.ts               500 ms smoothed live speed
    turn-sources.ts                  link extraction and merge
  features/
    turn-summary/                    the compact capsule and its speed history
    speed-details/                   the popover's speed tab
    turn-sources/                    sources list, favicon resolver
    hud-details/                     the floating popover shell (host UI kit)
  shared/                            formatters, site favicon
```

## Development

```bash
npm install
npm run check     # tsc --noEmit
npm run test      # vitest
npm run build     # vite build → release/*.vettapkg
```

The packaged artifact is produced by CI; `dist/` and `release/` stay out of Git.

## Not carried over

- Deriving metrics from `message-updated` character counts. That measured the cross-process event
  dispatch rate instead of generation speed, token-per-character differed several-fold between
  scripts, and thinking / tool-argument phases produced no events at all — which is why 0.3.21
  deleted that reducer and its store in favour of the host hook.