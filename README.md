# First Mate

The clean-room port of Infinitary's ship model to DeepSeek Harness: **you are the
captain, the root Agent is the first mate, and subagents are crewmates**. The
first mate plans, hands each independent piece to a crewmate in its own working
copy, then verifies and reports the outcome.

Four pieces, no new state store:

1. **`first-mate` skill** — when to dispatch, how to split work, the brief
   template, how to verify and integrate, how to report.
2. **`dispatch_crew` tool** — starts 1–6 in-process subagents (`spawn` provider)
   concurrently, each with its brief as the child's first message. In a git
   work tree every crewmate gets its own checkout at `.agents/crew/<name>` on
   branch `crew/<name>`; the call blocks until all settle and returns per-member
   `status`, `summary`, `stopReason`, `branch` and `path`. One failed crewmate
   never cancels the others.

   Crewmates mount their own agent preset: **`standard`** by default, set by the
   plugin config `memberPreset` (`""` inherits the parent's composition). Without
   this, a crewmate inherits the parent session's preset — so a read-only mode
   such as the `crew` preset would hand every crewmate the same empty toolbox,
   and dispatching could never produce a change. Keep the parent read-only and let
   the crew write.
3. **Crew tab** (`lib/client.js`) — a right-sidebar panel, opened from a **Crew**
   button in the session header. It reads the live Trajectory: every settled
   `dispatch_crew` call becomes a run card with each member's name, role, status,
   branch, worktree path and summary; a dispatch still in flight shows pending
   rows. Clicking a member opens its transcript beside the session, so a summary
   can be checked against what the crewmate actually did. The tool now returns
   one JSON document, and the panel parses that same document, so the model and
   the person see identical evidence.
4. **One system-prompt line** — points a parallelizable request at the skill.

## Use

Ask for something that splits into independent pieces. The first mate loads the
skill and calls:

```json
{
  "members": [
    { "name": "log-parser", "role": "parser", "brief": "Goal: … Where: src/log/parse.ts … Evidence: pnpm test log …" },
    { "name": "log-renderer", "role": "renderer", "brief": "Goal: … Where: src/log/view.ts … Evidence: …" }
  ]
}
```

The result comes back as one JSON document with one row per crewmate. The first
mate reads the diffs, runs the evidence, merges or opens a pull request, then
removes the worktree. Open **Crew** in the session header to watch the same runs
without asking the model to restate them.

![The Crew tab beside a session](assets/crew-tab.png)

Set `"isolation": "none"` for read-only jobs, or when the directory is not a git
repository (the tool falls back to the shared directory on its own and reports
`isolated: false`).

## What it deliberately does not do

- No second task database: the Session log is the source of truth.
- No card implementation: the installed **Decision Cards** bundle already owns
  decide/note cards; the skill tells the first mate to report through it.
- No scheduler, approvals or model routing of its own — those ship with dsh.
- No source from the upstream app: this is a clean-room design, documented in
  `docs/clean-room-first-mate.md` of the workspace.

## Roadmap

- **P0** (this bundle): `dispatch_crew` + skill + prompt, worktree isolation.
- **P1** (done): a Crew panel (client plugin) listing each crewmate, its role,
  live status, worktree branch, elapsed time and returned summary. Not yet:
  one click into the member's subagent Session.
- **P2**: task-graph dispatch on top of `agent-team`'s shared board
  (`dependsOn`, one owner per task).
- **P3**: scheduled re-checks of unmerged branches and CI, batched into one note
  card.
- **P4**: per-role model routing and project conventions as memory.


## Languages

Three surfaces are localized, all reachable from `locale/`:

- **Plugin metadata** — `locale/en.json` and `locale/zh.json` carry
  `meta.title`, `meta.description` and `meta.detail`. The host resolves them
  through the package `exports`, so `./locale/*.json` must stay exported or the
  plugin falls back to its bare package name.
- **Detail page** — `meta.detail` names a Markdown file under `docs/`
  (`docs/DETAIL.md` for English, `docs/DETAIL.zh.md` for Chinese). The file holds
  exactly one image line and the SVG sits beside it; `docs/*` and `./icon` are
  exported for the same reason.
- **Crew panel** — the dictionaries inline in `lib/client.js` are registered with
  `ctx.locale.register` and slot bodies receive a bound `t`. Times and plural
  forms follow the browser's locale, so nothing needs re-registering on a switch.

The model-facing strings (tool description, skill body, system-prompt line) stay
English on purpose: a Host plugin gets no locale service from DSH, so there is
nothing to translate them with.

## Development notes

- `lib/client.js` is the browser half; the plugin watcher rebuilds it and the page
  swaps it in without a refresh (`/plugins/events` streams the `rebuilt` frame).
  `lib/index.js` changes need a plugin reload (or app restart) because the host
  imports it once per activation.
- The Crew tab has no host projection and no remote namespace: it derives runs
  from `useTrajectory`'s `eventNodes` (settled calls) and `runningCalls` (live
  calls), which keeps the host half free of `@deepseek-ai/*` imports.
- `assets/crew-tab.png` is an SSR preview of the settled case.
