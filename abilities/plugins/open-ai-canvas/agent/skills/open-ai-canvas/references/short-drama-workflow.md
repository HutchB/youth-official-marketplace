# Short-drama workflow on the canvas (fast path)

The usual mistake in drama work is producing a page of text and script nodes with no image or video
nodes. That is not a delivered workflow. Use `build_drama_workflow` to build the whole graph in **one
tool call**.

## What it creates

| Input | Nodes created |
| --- | --- |
| `style` | one `text` node（画风与统一设定） |
| `characters[]` | one `image` node per character（角色定妆） |
| `scenes[]` | one `image` node per scene（场景概念） |
| `shots[]` | per shot: one `image` node（首帧）+ one `video` node（镜头视频, depends on the image） |

Edges are added automatically. Every `image` / `video` node gets a model auto-selected from the
canvas model catalog (prefers host-synced models) and written to node metadata (`channelId` /
`channelModelKey` / `logicalModelId`) so the next `run_nodes` does not fail with "no model".

## Minimal call

```json
{
  "canvas_id": "<id>",
  "style": "写实电影感，暖黄夜灯，宋代汴京",
  "aspect_ratio": "9:16",
  "duration_seconds": 5,
  "characters": [{ "name": "沈砚", "description": "宋代书生，青衫" }],
  "scenes": [{ "name": "州桥夜市", "description": "汴京虹桥夜景" }],
  "shots": [
    { "id": "SHOT-01", "title": "夜雨入城", "prompt": "沈砚走进州桥夜市，雨夜暖灯", "imagePrompt": "…", "videoPrompt": "…", "durationSeconds": 5 },
    { "id": "SHOT-02", "title": "桥头回望", "prompt": "沈砚在桥头回望，镜头缓慢推近", "durationSeconds": 5 }
  ]
}
```

`shots[].prompt` is required; `imagePrompt` / `videoPrompt` override it per node. `durationSeconds`
and `aspectRatio` can be set per shot, inherited from top-level defaults.

## After building

- Check the return `by_type` (`image` / `video`) and `mapping` (keys → node ids).
- `mapping["vid-1"]` is the first shot's video node; `mapping["img-1"]` its first-frame image.
- To generate: call `run_nodes` with the video (and/or image) node ids once, in order. Passing
  `run: true` to `build_drama_workflow` does the same but spends quota — tell the user first.
- `focus_canvas_node` once on the final video node; do not focus every created node.

## Efficiency rules for both normal and team sessions

1. One `build_drama_workflow` for the whole shot list — not `add_node` × N or repeated
   `get_canvas_snapshot`.
2. Team: writers/storyboarders deliver the shot table as text; the leader turns it into nodes in one
   call. Members do not call canvas tools in parallel.
3. No UI clicking to create nodes; `click_canvas` is only for demonstrating the interface.
4. Check model availability once before `run_nodes` (`list_canvas_models`); if none, still create the
   whole graph and tell the user which model is missing — never fake images/videos.
