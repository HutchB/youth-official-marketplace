# GitLab Workbench

An Youth plugin that turns GitLab into a to-do list and hands any item to the AI with its context.

## Requirements

- Youth Desktop 0.5.59 or later
- [GitLab CLI](https://gitlab.com/gitlab-org/cli) installed and signed in (`glab auth login --hostname <host>`). The plugin runs `glab` with your login; it never reads or stores a token.

## Surfaces

| Surface | What it does |
| --- | --- |
| **GitLab** page (sidebar) | *Inbox*: every pending to-do across your instances — review requests, assignments, mentions and failed pipelines — merged into one row per merge request, ordered by what unblocks other people. *Merge requests*: one project's open merge requests with a detail pane holding the pipeline, approvals, changed files and comments. Sidebar badge = number of pending to-dos. |
| **In the conversation** | Two surfaces: the `gitlab_inbox` answer renders as a clickable list, and a one-line project summary sits under the latest reply when the folder is a GitLab clone (open merge requests, how many are yours, latest pipeline state) — click it to open the workbench. A merge request opened from a panel renders in a full-size overlay (diffs, pipeline, approvals, comments), because panel rectangles may not portal to the body. |
| **Project** activity tab | The same shape as the GitHub plugin's panel, not a second design: a header (path · instance · refresh · open in workbench), a **stats card** of six clickable numbers (open merge requests, assigned to you, open issues, stars, forks, pipelines — each opens the matching GitLab page), a **branch card**, then the project's open merge requests as compact rows (`!128 · branch · @author · 5 min ago · pipeline state`). |
| `gitlab_inbox` Agent tool | Returns the same to-do list to the AI, e.g. for "what needs me on GitLab?" or a scheduled morning digest. |
| **In the conversation** | The tool call renders as a card instead of JSON: each item with its project, number, why it is waiting and a reminder count; a row opens the project, the arrow opens GitLab. Pending, failed and empty states each say what happened. |

## Getting connected

### Why the panel probes before it speaks

The connection state the store holds can lag: an earlier attempt may have failed while a command was
still switched off, and that verdict used to stick. The panel therefore runs its own probe and trusts
it over the stored state — if `glab --version` answers, the panel shows "glab is ready" and asks the
host to re-check, instead of claiming the CLI is missing while printing its version underneath.

`refresh()` also drops the cached resolution before every check, so recovering from a settings change
never needs an app restart.

### Signing in from the plugin

Two failures look the same and are not: the CLI is missing, or it is installed but has no session. The plugin keeps them apart and gives each its own action.

- **Missing CLI** → *Let the AI install it* (a prompt with the platform's install command), or *Copy the command*.
- **Installed, not signed in** → a **login dialog inside the plugin** with the same three choices `glab` offers: **Token** (paste an access token — works through VPN), **Web** (the plugin runs `glab auth login --web`, glab opens the browser and finishes on its callback), **Device** (the plugin shows the `--device` command and can hand it to the AI, because the code is printed live and cannot be captured here). Then pick the target instance (the one from the current clone, any configured host, or type a new one — `glab`'s own prompt does the same), open its token page with the name (`Youth`) and scopes (`api,read_api`) prefilled, paste the token, and the plugin runs `glab auth login --hostname <host> --token …`. It then verifies with a real request, records the host in the settings (otherwise a refresh would only ask gitlab.com again) and reloads the page. No terminal, no restart, and the token is never written to plugin storage — `glab` keeps it.

Self-hosted instances usually cannot finish the browser OAuth callback (VPN, internal DNS, an `issuer` that points at an internal address), which is why the token path is the primary one rather than a fallback.

The settings button lives only in the host page header; panels do not carry a second copy.

### After installing, retry works

Youth's process keeps the `PATH` it started with, so a `glab` installed from the conversation is invisible to it. The plugin resolves it in four steps, cheapest first, **without needing a shell**:

1. `glab` on `PATH` (works once the app restarts);
2. `where glab.exe` / `which glab`, then the directory it reports;
3. the home directory from `git config --global --list --show-origin` (git is a declared command and needs no shell), expanded to the per-user install directories — `%LOCALAPPDATA%\Programs\glab`, `%LOCALAPPDATA%\Microsoft\WinGet\Links`, `~/scoop/shims`, `~/.local/bin`, …;
4. the usual system directories.

Each candidate is proved by running `glab --version` with that folder placed in the child's `PATH` — libuv resolves the executable from the environment you pass, so no absolute path has to be handed to `command.run` (which only allows declared command names). When the user *has* allowed `cmd` / `sh`, an absolute path is executed through them instead; if not, the env-`PATH` route is used and nothing breaks.

The answer is cached per runner and dropped by **Retry**, so the panel comes to life right after installing; no restart, no terminal.

To see which step succeeds on this machine, run the same four steps outside Youth:

```bash
node scripts/where-glab.mjs
```

### Signing in from the plugin

Two failures look the same and are not: the CLI is missing, or it is installed but has no session. The plugin keeps them apart and gives each its own action.

- **Missing CLI** → *Let the AI install it* (a prompt with the platform's install command), or *Copy the command*.
- **Installed, not signed in** → a **login dialog inside the plugin**: it opens the instance's token page with the name (`Youth`) and scopes (`api,read_api`) prefilled, takes the token, runs `glab auth login --hostname <host> --token …`, then verifies with a real request and refreshes the page. No terminal, no restart, and the token is never written to plugin storage — `glab` keeps it.

Self-hosted instances usually cannot finish the browser OAuth callback (VPN, internal DNS, an `issuer` that points at an internal address), which is why the token path is the primary one rather than a fallback.

The settings button lives only in the host page header; panels do not carry a second copy.

### After installing, retry works

Youth's process keeps the `PATH` it started with, so a `glab` installed from the conversation is invisible to it. The plugin therefore resolves the executable itself:

1. `glab` on `PATH` (works once the app restarts);
2. `where glab.exe` / `which glab`;
3. `%LOCALAPPDATA%` (asked from the shell, since the renderer has no environment) → the winget/scoop locations under it;
4. the usual system directories.

The host's `command.run` only allows command names declared in `plugin.json`, so an absolute path is never handed to it directly — it is executed through `cmd /c` / `sh -c`, which is why `cmd` and `sh` are declared.

On Windows the arguments must be passed **separately** (`cmd /c ‹path› --version`): libuv quotes the path itself. Joining them into one quoted string (`cmd /c "\"C:\a b\x.exe\" --version"`) makes cmd treat `\"C:…\"` as a literal and answer *"is not recognized as an internal or external command"* — measured, not assumed. A test pins the exact argv.

If `cmd` / `sh` are switched off in the plugin's command list, the plugin falls back to running `glab` by name with the resolved folder prepended to the child's `PATH`.

The resolved answer is cached per runner and dropped by **Retry**, so the panel comes to life right after installing instead of asking for an app restart.

To see which step succeeds on the current machine, run the diagnostic — it walks the same four steps outside Youth:

```bash
node scripts/where-glab.mjs
```

The plugin never asks for a token of its own and never installs system software silently. What it does instead, when `glab` is missing or signed out, is hand the job to the AI in the current conversation:

- **Let the AI install it** puts a prompt in the input with the platform's install command, the `glab auth login --hostname <host>` step, a token fallback for instances where the OAuth callback cannot complete (VPN, internal DNS, issuer mismatch), and the verification commands. The user reviews and sends it.
- **Copy the command** puts just the command on the clipboard, for people who prefer their own terminal.
- **Retry** re-probes login and reloads the inbox, so the panel fills in without a restart.

In **Settings → Instances**, clicking a host runs a real `projects?membership=true` request and reports the count. That is deliberate: `glab auth status --hostname` fails on self-hosted instances whose credentials glab stores under another entry, and reporting those as "not signed in" sent people looking for a login they already had. When the check does fail, the dialog offers the fix — *Let the AI install it* or *Let the AI sign in* — instead of leaving a red dot to interpret.

## Instances

One plugin, many deployments. `gitlab.com` and any self-hosted host can be configured side by side in Settings → *Instances* (one host per line, port included when the web UI uses one).

- Every request carries `--hostname`, because `glab` otherwise guesses from the current directory's remote and can answer with another instance's data.
- Cache keys, remembered clone paths and to-do deduplication all include the host: `group/project` on two instances are two projects.
- HTTPS port belongs to the instance (`https://gitlab.example.com:8443`); an SSH port does not (`ssh://git@host:2222` still serves its web UI on `https://host`).

## Diffs

A merge request opens with its changed files as real unified diffs: two gutters, added and removed lines colored, hunk headers kept, each file collapsible. The text comes from `merge_requests/:iid/diffs`; when GitLab omits it because the diff is too large, the file says so instead of showing an empty box.

## Sidebar sections

The page is a list-and-detail workspace: choosing a row opens it on the right without losing your place in the list. Eight tabs, all scoped to one project once one is open:

- **Inbox** — GitLab to-dos, grouped by what you have to do, one row per merge request, mark-as-handled in place.
- **Merge requests** — open / merged / closed with the full detail pane: pipeline, approvals, real diffs, comments, and the write actions behind a confirm dialog.
- **Issues** — assigned to me by default, switch to everyone; click one to hand it to the AI.
- **Pipelines** — every pipeline with a status filter, expanded into stages and jobs (retry / cancel from the same row).
- **Commits** — history of the branch, and a commit opens with its stats and the files it touched (same diff renderer).
- **Files** — walk the repository tree and read files without leaving the app; binary and oversized files say so.
- **Members** — who has access and at which level; ask the AI what someone is working on, or open their merge requests.
- **Milestones** — active milestones with due dates and descriptions.

The page is not full-bleed: title, a one-line description and the tabs share one column, and refresh plus settings live in the host's page header.

## Issues

The third tab lists a project's issues, defaulting to **assigned to me**; switch scope or state above the list. Clicking an issue puts a triage prompt into the conversation input, and the arrow opens it in GitLab. Counts come from `X-Total`.

## Pipelines

The pane answers "which stage stopped it, and what did the job say" rather than "red or green":

- stages with their jobs, durations and the worst outcome of each stage;
- the tail of a failed job's log, read from `jobs/:id/trace` (plain text, not JSON);
- retry or cancel a pipeline, retry or cancel a job — each confirmed first, with the exact request shown;
- polling only while the pipeline can still change.

`manual` and `skipped` are shown as neutral, never as passing: a pipeline nobody ran has verified nothing.

## Hand-offs

*Review with AI*, *Fix the pipeline* and *Triage* put a brief into the current conversation's input (not sent) and start from the item's own clone: project, merge request, source and target branch, pipeline state and the failing jobs. Every brief tells the AI to draft and wait for confirmation before committing, pushing, merging, approving or commenting.

The folder is looked up in this order: the remembered clone (verified against the project's remote) → a clone found through Settings → *Code folders* → the guide dialog, which can point at an existing clone or run `glab repo clone` into a chosen parent.

## Finding the clone

The activity tab needs one fact: which GitLab project the conversation's folder belongs to. It asks twice, because the first way is not always available:

1. `git remote -v` in that folder;
2. the folder's own `.git/config`, read with the plugin's file permission — walked upwards like git does, so a conversation started in `repo/packages/app` still finds the clone. Linked worktrees (`gitdir:` pointer plus `commondir`) and submodules are followed.

The second exists because on macOS a `/usr/bin/git` that is still the Xcode command-line-tools shim is refused by the host before it can spawn, and an app-launched Youth may not have Homebrew's git on its `PATH`. When neither route works the panel says *"Cannot read this folder's git"* instead of blaming the folder.

Answers expire and are re-checked in place: a project 5 min, "no project here" 20 s, "git cannot run" 10 s. The panel also re-checks when it becomes visible or the window regains focus, so cloning a repository, installing the tools or granting file access takes effect without a restart.

## Data and refresh

- One inbox refresh is one `GET /todos?state=pending` per instance, paged until a short page arrives (100 per page, at most 20 pages).
- Merge request lists read `X-Total` and `X-Next-Page` from `glab api -i`: the count is exact and "load more" appears only when GitLab says there is another page.
- A failing instance is reported next to the list, not instead of it: the other instances still show their items.
- Background refresh defaults to every 5 minutes (Settings → *Background refresh*, 0 turns it off); new to-dos raise a toast.
- A merge request opened from the activity tab or the inbox shows in an overlay hosted by a global slot; approve, comment and merge stay in the workbench where the confirm dialog lives.
- **Mark as handled** on an inbox row calls `POST /todos/:id/mark_as_done` for every reminder behind that row, then drops it locally. Failures are counted and the list is reloaded so it never claims more than GitLab agrees with.
- Settings and the last snapshot are kept in the plugin's private storage (`~/.youth/plugin-data/gitlab-workbench/`).

## Approvals and tiers

Free instances expose approve, unapprove, reset and the approval state; approval *rules* are Premium. When the rules are unavailable the pane says how many people approved and that the instance does not report a required count, instead of inventing one.

## Permissions

| Permission | Why |
| --- | --- |
| `ui.slot.workspace-view`, `ui.slot.activity-tab` | The GitLab page and the project tab |
| `ui.slot.tool-call` | Optional: renders `gitlab_inbox` as a list in the transcript. Without it the host's default tool row is used and nothing else changes. |
| `agent.command.run` (`glab`, `git`, `where`, `which`, `cmd`, `sh`) | Read GitLab through `glab`; find a just-installed `glab` (`where`/`which`, and `cmd`/`sh` only when an absolute path has to be executed); detect clones with `git` |
| `agent.session.write` | Put a hand-off brief into the conversation input |
| `agent.tools.register`, `agent.toolHandler.execute` | The `gitlab_inbox` tool |
| `storage.read`, `storage.write` | Settings, clone map, last snapshot |
| `ui.slot.global` | Optional: the full-size merge request overlay. Without it, panels keep the inline detail pane. |
| `ui.slot.turn-card` | Optional: the one-line project summary under the latest reply. |
| `fs.read` | Read `.git/config` when git cannot run |
| `shell.openExternal` | Open merge requests, pipelines and jobs in the browser |

## Icons

The GitLab fox is an inline SVG (`src/shared/components/gitlab-mark.tsx`), not an Iconify name: Solar has no such brand mark, and `icon-[solar--gitlab-bold]` rendered as an empty square in the host. Brand marks must be the official shape, so it is drawn from the official logo path and follows `currentColor`.

## Files

```text
src/
  index.tsx                          activation: workspace view, project tab, Agent tool
  domain/
    glab-client.ts                   glab api wrapper: hosts, paging, error classification, raw text
    instance.ts                      host and project-path identity
    project-locator.ts               git remote and .git/config → project
    gitlab-types.ts                  merge request, pipeline and job shapes
    inbox.ts                         to-dos → grouped, de-duplicated rows
    inbox-queries.ts                 one to-do list per instance, merged
    merge-requests.ts                lists, detail, pipelines, job logs
    write-actions.ts                 one API call per action, with the request it will send
    handoff-prompts.ts               the briefs handed to the AI
    settings.ts                      instances, scopes, polling
    workbench-store.ts               settings, connection state, snapshot
  features/
    workbench/                       the page: inbox, merge requests, detail, write dialog, settings
    current-project/                 the activity tab and its probe cache
  shared/                            status pill, dialog shell, formatters, store subscription
  tools/gitlab-inbox.ts              the Agent tool
  test/                              domain and component tests, plus the fake glab server
```

## Development

```bash
npm install
npm run check     # tsc --noEmit
npm run test      # vitest
npm run build     # vite build
```

`src/test/fake-glab.ts` answers the endpoints this plugin uses with the real shapes — paging, `state` / `scope` / `source_branch` filters, per-instance failures. Add a case there before changing a request.
