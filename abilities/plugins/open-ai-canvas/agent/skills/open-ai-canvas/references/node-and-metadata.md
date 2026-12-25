# Canvas node types and metadata

This is the field-level truth for the node types the canvas ships. It is derived from a real
1.9.0 canvas (`GET /api/canvas-projects/:id`), not from the upstream type names, because the
names and the fields disagree in exactly the places that bite.

`get_node_schema <type>` returns the live subset; the table below adds what the schema cannot say
— where a node's body actually lives, and what it looks like after the app renders it.

## Where the body goes

| type | body field | read by | note |
| --- | --- | --- | --- |
| `text` | `metadata.content` (+ `metadata.prompt` mirrored) | the text node's editor | writing only `content` leaves the prompt empty and generation has nothing to send |
| `script` | **`metadata.composerContent`** + `metadata.storyboard` | the storyboard composer | `metadata.content` is ignored here — a script node built with `content` looks empty |
| `markdown` / `html` / `svg` | `metadata.content` | the viewer | no generation |
| `image` | `metadata.prompt` + `metadata.parameters` | the media node | the produced file is `metadata.content` (a resource URL), never the prompt |
| `video` | `metadata.prompt` + `metadata.referenceImages` | the media node | same split as image |
| `audio` | `metadata.prompt` | the media node | same split |
| `config` | `metadata.config` | the config node | this is where `model` normally lives for media nodes |
| `frame` | `metadata` free-form | layout only | |

Practical rule: **a node holds its prompt, not its product.** After a generation the product
lands in `metadata.content` (or `metadata.storageKey`) and the prompt stays where it was. Do not
overwrite the prompt with the result.

## Models

- A media node usually has **no** model of its own. The canvas picks from its configured channels.
- `run_generation` passes `model` only when the node (or `metadata.config`) names one; otherwise
  the canvas default applies. Sending an empty model is not the same as omitting it.
- "No model configured" is a per-node condition, not a workflow-wide failure. Nodes that already
  exist keep their place; run them after the channel is configured.

## Layout

`apply_workflow` lays nodes out by dependency depth: column = depth, row = order within the depth.
`LAYOUT_STEP_X` / `LAYOUT_STEP_Y` come from `server/src/canvas-node-contract.ts`. A node placed by
hand keeps its `position`; the compiler only fills the ones you omit.

## What the reader is looking at

- Media nodes are lazy: the thumbnail only appears once the resource resolves (`data-canvas-image-ready`).
- `data-node-lod` switches between `full` and a reduced render at distance; a node can exist on the
  canvas and still not be mounted as a DOM node when zoomed far out. A missing `[data-node-id]`
  therefore means "not rendered", not "not created" — read state to know the difference.
