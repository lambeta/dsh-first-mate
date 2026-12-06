![A lead dispatching three briefs to three crewmates, each in its own worktree](preview.svg)

First Mate adds three things to a DSH profile, and nothing else.

**The `dispatch_crew` tool.** The lead writes one brief per crewmate — goal, boundaries, deliverable, evidence, stop condition — and the tool starts each as a subagent. In a git repository every crewmate gets its own branch and worktree under `.agents/crew/<name>`, so their edits never land in each other's files or in yours; outside a git repository they work in the session directory and report `isolated: false`. One crewmate failing, or a worktree that cannot be created, fails that row only.

**The `first-mate` skill.** It carries the method: split the request into independent pieces, write the whole brief down, then verify what comes back against the diff and the commands' output instead of trusting the summary.

**The Crew tab.** A panel beside the session reads the Session's trajectory — every settled `dispatch_crew` result and every call still in flight — and lists runs with their members, statuses, branches, paths and summaries. Each crewmate carries the id of the session it ran in, and clicking its row opens that transcript in a pane of its own, so a summary can be checked against the real transcript. It needs no host remote and no extra network round trip.

Each crewmate mounts its own agent preset (`standard` by default, set by the plugin config `memberPreset`), so a session that cannot write files itself can still hand out work that does.
