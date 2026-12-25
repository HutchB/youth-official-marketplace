# Workflow recipes (with the failure modes that actually happen)

`apply_workflow` is one request: nodes + edges, auto-laid out by dependency depth, idempotent by
`key` (a second run patches instead of duplicating). Generation never runs unless `run: true` and the
node carries `{"run": true}`.

## Minimal shape

```json
{
  "canvas_id": "<id>",
  "workflow": {
    "nodes": [
      { "key": "style", "type": "text",  "title": "画风", "metadata": { "content": "…" } },
      { "key": "script", "type": "script", "title": "分镜", "metadata": { "content": "…" }, "depends_on": ["style"] },
      { "key": "shot1", "type": "image",  "title": "首镜", "metadata": { "prompt": "…" }, "depends_on": ["script"] }
    ],
    "edges": [{ "from": "style", "to": "script" }, { "from": "script", "to": "shot1" }]
  }
}
```

`depends_on` and `edges` say the same thing; give one of them. Keys are what `mapping` returns, so
`mapping.script` is the node id you pass to `run_nodes`.

## The four ways it goes wrong

**1. Node created but the body is empty.**
`script` reads `metadata.composerContent`, not `metadata.content`; `text` reads `content` and mirrors
`prompt`. The plugin normalises `content`/`text` into the right field on create and patch, but if you
pass exotic keys the node will be empty and look "created but broken". See `node-and-metadata.md`.

**2. One node has no model, and the whole batch looks failed.**
Avoid needing a model: text and script nodes are *written*, not generated (`run_generation` patches the
body and spends nothing). Media nodes fall back to the canvas's default channel; when that also fails,
`run_nodes` records the failure and **keeps going** (`stop_on_error: false` by default). Read
`failed` and `results[i].error` instead of re-running everything.

**3. revision_conflict.**
Something else (the user, another tab) moved the canvas between your read and your write. Re-read with
`get_canvas_snapshot`, then re-apply with the new `revision` as `base_revision`. Never retry blindly —
a stale retry either conflicts again or, worse, applies on top of someone's edit.

**4. Wrong node type name.**
`compileWorkflow` rejects unknown types with `unknown_node_type` and the whole request fails. Call
`list_node_types` first; runtime types added by the canvas are listed there but have no field schema,
so read one existing node before writing another.

## After applying

1. `get_canvas_snapshot` → confirm `node_count` grew by exactly what you sent.
2. `focus_canvas_node` on the terminal node so the user sees where it landed (an edge arrow appears if
   it is outside their viewport).
3. Only then ask whether to run. Say how many nodes will generate and that it costs quota.

## Sizing

A 20-shot storyboard is ~25 nodes and one request — do not loop `add_node`. If you need to revise one
node later, `update_node` with just the changed fields; the `__key` in its metadata keeps it idempotent
for the next `apply_workflow` pass.
