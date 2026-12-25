# Making the canvas react on screen

Everything the user "sees happening" comes from one channel: `GET /__canvas/agent/events` (SSE).
The shim publishes; the page's overlay (`/__canvas/agent/overlay.js`, injected into every
`index.html` the shim serves) consumes.

## What the user sees, and what triggers it

| Trigger | Visible result |
| --- | --- |
| any `tools/call` | HUD chip with the tool name and the node title; cursor moves to the node's rect when it is on screen |
| `focus_canvas_node` | cursor moves, node outlined, ripple at the landing point; an edge arrow appears when the node is outside the viewport |
| `click_canvas` | real pointer/mouse/click sequence dispatched at the target, cursor + ripple at that point |
| user moves their own mouse | virtual cursor hides for ~1.6 s, then comes back at the latest position |

## What it cannot do

- **The Youth sidebar is a different document.** The overlay runs inside the canvas page. Clicking
  or pointing at the app's own sidebar, tabs or composer is impossible from here — say so instead of
  reporting a click you did not make.
- **It does not move the canvas viewport.** The viewport is a transform owned by the app; writing it
  from outside gets overwritten on the next frame and breaks the user's zoom. Off-screen targets get
  an edge arrow, and `scrollIntoView` is attempted once for the cases where a scroll container exists.
- **No page open = dropped command.** `focus_canvas_node` / `click_canvas` return `viewers: 0` and a
  note saying the command was dropped. Treat that as "ask the user to open the canvas", not as success.

## Coordinates

Node rects come from `getBoundingClientRect()` on `[data-node-id]`, which already includes the
world-layer pan/zoom. Nodes outside the viewport still have a rect (possibly negative or beyond the
window) — that is what the edge arrow uses. A node that is not in the DOM at all means the canvas has
not mounted it yet; the overlay keeps looking for up to 6 s after a `focus` before giving up.

## Debugging, in order

1. Is the page injected? `curl -H 'Accept: text/html' <origin>/` must contain `agent-overlay.js`.
2. Is the stream alive? `curl -N <origin>/__canvas/agent/events` — one `retry:` line, then `data:` frames.
3. Does a tool publish? `focus_canvas_node` → look for `{"type":"command",...}` in step 2.
4. Is the node in the DOM? In the page console: `document.querySelectorAll('[data-node-id]').length`.
5. Turn it off to bisect: `localStorage.openAiCanvas.agentCursor = "off"`, or create an empty file
   `no-agent-overlay` in the service data directory.
