# E-commerce: which bundled skill, in what order

E-commerce work in this plugin is **deterministic**: 12 shop skills ship inside the package
(`agent/skills/<name>/SKILL.md`), so they are readable offline with no login and no `list_skills`
round-trip. Pick by the goal below; do not invent the craft.

## Bundled skill map (offline, `agent/skills/`)

| Goal | Skill id (folder) | What it produces |
| --- | --- | --- |
| Amazon A+ / Premium A+ module plan | `amazon-a-plus` | module layout + copy blocks + image briefs |
| Amazon-compliant white background hero | `amazon-white-background` | clean hero images that pass Amazon's rules |
| Cross-platform main image set | `ecom-main-image-prompts` | prompt pack for listing main images |
| Chinese-typeset detail page | `item-detail` | detail-page modules with real typography |
| Conversion main image with copy | `item-selling-point` | selling point + typeset main image |
| Selling points → shot list | `selling-point-storyboard` | storyboard that maps claims to frames |
| Garment / accessory on a real model | `model-try-on` | try-on image or short video |
| Consistent multi-angle product set | `multi-angle-set` | angle set with a shared look |
| Short commerce video ad | `product-video-ad` | selling point → script → shot prompts → video |
| Unboxing / comparison review | `unboxing-comparison-review` | review-format script + frames |
| Silent visual comedy spot | `visual-comedy-director` | no-dialogue comedic ad breakdown |

These are the same packages the canvas bundles upstream — copied verbatim, so their instructions
match what the canvas itself would follow.

## Deterministic order

1. **Decide the claim** — `item-selling-point` (or `amazon-a-plus` for A+ pages).
2. **Turn the claim into frames** — `selling-point-storyboard`.
3. **Produce the asset** — exactly one of `ecom-main-image-prompts`, `item-detail`,
   `model-try-on`, `multi-angle-set`, `product-video-ad`, `unboxing-comparison-review`,
   `amazon-white-background`, `visual-comedy-director`.
4. **Assemble** — write the graph with `apply_workflow`, then run only the media nodes.

Steps 1–2 are text. In canvas terms: `text` / `script` nodes are **written** (free); `image` /
`video` / `audio` nodes **generate** (spends the user's quota). Never run generation before the user
agrees on how many nodes will run.

## Two libraries, do not confuse them

| Library | Where | Read with | Needs login |
| --- | --- | --- | --- |
| **Bundled** (this plugin) | `agent/skills/<id>/SKILL.md` on disk | host skill loader | no |
| **Runtime** (canvas backend, 73 skills) | canvas binary | `get_skill` / `read_skill_file` | yes |

The 12 e-commerce skills above are bundled. The canvas *also* has 12 runtime e-commerce skills with
different ids (`16000000000102` 定位与命名策略, `16000000000097` 广告文案四步系统, …) — those cover
brand positioning and full-funnel planning, which the bundled set does not. Reach for the runtime
library only when the task is brand strategy rather than asset production.

## Presets

`list_skill_presets` (runtime) still works when the canvas is logged in: `ad-full-chain`,
`ecom-image`, `brand-positioning`. Use a preset when the user says "do the whole thing" and the
canvas is reachable; use the bundled map when it is not.
