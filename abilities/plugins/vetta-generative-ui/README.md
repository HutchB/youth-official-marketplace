# Youth Generative UI

Lets the Agent answer with interactive views rendered inline in the conversation.

## Agent tools

| Tool | Purpose |
| --- | --- |
| `render_ui` | Declarative view built from the plugin's component library. Validated with zod; the same schema is converted to the JSON Schema the model sees (`src/domain/ui-schema.ts`). |
| `render_html` | Model-written HTML in a sandboxed iframe. |

Both are scoped to `conversation` and `project`. Each tool call row is replaced by the view through `registerToolCallSlot`; controls are disabled until the call succeeds.

### When the Agent is nudged to use a view

A static system-prompt block (`src/prompt/visual-answer-guidance.ts`, permission `agent.systemPrompt.write`) is added in `conversation` and `project` chats. It lists the visual cases (comparisons, numbers and trends, plans and timelines, multi-input collection, things to play with) and the cases that should stay plain text, and prefers `render_ui` over `render_html`. Edit that file to tune how eagerly views are used.

### `render_ui` components

- Content: `heading`, `text`, `badges`, `alert`, `divider`, `stats`, `keyValue`, `table`, `list`, `progress`, `image`, `chart` (Chart.js)
- Interactive: `form` (`text`, `textarea`, `number`, `email`, `url`, `date`, `time`, `select`, `multiselect`, `radio`, `checkbox`, `switch`, `slider`), `actions` (quick replies)
- Layout: `card`, `columns` (optional `weights`, e.g. `[2,1]`), `tabs`; containers nest up to 3 levels. `form.columns` (1-3) and `field.span: "full"` control form layout; document `width: "wide"` gives dense views more room

Form submission and quick replies call `conversation.sendPrompt`, so they arrive as the user's next message. A form submission includes the exact values as JSON. Completed interactions are stored per tool call in plugin storage (`interactions/<toolCallId>.json`), so a reopened conversation shows the form as submitted.

The model-facing schema describes nested container blocks by reference to keep it small (~12 KB); runtime validation is strict and returns exact issue paths to the model.

### `render_html` sandbox

- `sandbox="allow-scripts"` without `allow-same-origin`: opaque origin, no access to host DOM, storage, cookies or plugin APIs; no popups, navigation or forms.
- Injected CSP: `connect-src 'none'`, `form-action 'none'`; scripts, styles, fonts and images may load inline or over https.
- An injected stylesheet exposes the host theme as `--vg-*` variables and `vg-*` helper classes. Theme switches are pushed in via `postMessage` without reloading the view.
- `window.vetta.sendPrompt(text)` posts to the host. The host accepts messages only from that iframe's window and asks the user to confirm before sending.
- Height follows content (120–1600 px) unless `height` is set. Partial HTML is not mounted while the call is streaming.

### `render_html` source view, open with and side panel

- The card header has a Preview / Source toggle (same segmented control as host Markdown code blocks). Source shows the **model-written HTML only** — no injected sandbox stylesheet, theme variables, bridge script or vendored libs — with lightweight HTML/CSS highlighting (`src/domain/highlight-html.ts`), line numbers, wrap-lines toggle and copy.
- The "Open with" button opens a menu matching the host file preview's open-with menu: search, **Open with default app**, `.html`-associated apps (Windows, with icons) and **Choose another app…**. It calls `ctx.ui.listHtmlDocumentOpenWithApps()` and `ctx.ui.openHtmlDocument(srcDoc, { title, openWith })` (Plugin API `^2.33.0`; permission `shell.openExternal`), handing the assembled sandbox document (theme + injected libs) to the chosen program. Older hosts only get the default item via the pre-2.33 API; hosts without `openHtmlDocument` hide the button. The side-panel view reuses the same menu.
- "Open in side panel" puts the same sandbox view, full height, in a host activity-panel tab (`registerActivityTab` + `openActivityTab(HTML_PANEL_TAB_ID, { width: "max" })`, permission `ui.slot.activity-tab`, `initiallyVisible: false`). Theme switches keep pushing into the panel iframe, and the document state stays alive while switching tabs. Both this entry and the enlarged dialog are kept: the side panel is for docked, long-lived viewing; the dialog is for a quick wide check inside the conversation.

## Layout width

The view renders inside the conversation column, which the host caps at about 768px (`max-w-3xl`). Generated views must not depend on a wider budget:

- Blocks lay out against their **own container** (`@container` queries), not the viewport, so the same document reflows in the column and in the enlarged overlay. `columns` only splits side by side from `@2xl` (672px) — below that it stacks.
- Wide content scrolls inside its own frame instead of being clipped: the table body is a focusable `overflow-auto` box, and stat labels truncate with the full text in `title`.
- Both tool descriptions and the system-prompt block now carry the width budget (≈700px inline, ~6 table columns, two columns over three or four when a cell holds a sentence), so the model designs for the column in the first place.

### Enlarged view

Every view has an "Open enlarged" button (`src/features/view-shell/`): the declarative view re-renders at ~1180px in a host `Dialog`, and custom HTML gets a second iframe at that width rather than a scaled-down inline frame. The inline copy stays mounted, so form input and scroll position are not lost. The sandbox bridge reports horizontal overflow (`overflowX` on the resize message), so a page wider than the column shows a one-line hint pointing at the button.

## Development

```bash
npm install
npm run check
npm run test
npm run build
npx vetta-plugin-cli watch
```
