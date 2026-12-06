/**
 * dsh-first-mate — Host half.
 *
 * The clean-room port of Infinitary's "first mate + crewmates" model onto
 * DeepSeek Harness primitives:
 *
 * - a first mate is the root Agent, taught by the `first-mate` skill and one
 *   short system-prompt section;
 * - a crewmate is an in-process subagent started through `ctx.subagents`;
 * - a crewmate's isolated working copy is a git worktree under `.agents/crew`,
 *   passed as the child's `cwd`;
 * - the brief is the child's first user message, so the tool call is the whole
 *   handover and no extra state store is needed.
 *
 * The whole bridge is one tool (`dispatch_crew`), one skill and one prompt
 * section. Cards, schedules, approvals and the subagent tree stay with the
 * packages that already ship them.
 */

import { execFile } from 'node:child_process'
import { appendFile, mkdir, readFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { promisify } from 'node:util'

export const name = 'first-mate'

/** Services this plugin needs before it may register anything. */
export const inject = ['tools', 'subagents', 'skills', 'systemPrompt', 'workingDirectory']

const SKILL_NAME = 'first-mate'
const SKILL_PROVIDER = 'dsh-first-mate'
/** Rank shared by packaged skill providers (see @deepseek-ai/dsh-skill). */
const BUNDLED_SKILL_RANK = 600

const MAX_MEMBERS = 6
const MAX_BRIEF = 20000
const MAX_ROLE = 80
const MAX_SUMMARY = 4000
const NAME_PATTERN = /^[a-z][a-z0-9-]{0,31}$/
const WORKTREE_DIR = '.agents/crew'
const EXCLUDE_ENTRY = '.agents/'
/** Preset a crewmate runs under; `standard` is the preset that can actually write. */
const DEFAULT_MEMBER_PRESET = 'standard'

const runFile = promisify(execFile)

const SKILL_DESCRIPTION = 'Plan the work yourself, then hand each independent piece to a crewmate through '
  + '`dispatch_crew`: one brief, one job, its own git worktree, results back as evidence. Load this when a request '
  + 'splits into parallelizable parts or spans several files and concerns; not for a single small edit or work whose '
  + 'shape is still unclear.'

const SKILL_CONTENT = `# Running a crew

You are the first mate. You plan, brief, verify and report; crewmates do the work.
A crewmate is a subagent with its own context window. It does not see this
conversation, so the brief is the whole handover.

## When to load this skill

- The request splits into independent pieces (different files, modules, checks, or questions).
- Two or more of those pieces can run at the same time without waiting for each other.
- The work is large enough that doing it serially would bury this conversation.

Skip it for one small edit, for a question, or while you still do not know what
the pieces are. Do reconnaissance first; dispatch second.

## Before dispatching

1. Read enough of the repository to name the files and boundaries.
2. Split the work so pieces touch disjoint files. Overlapping edits in two
   worktrees are merge conflicts you will own later.
3. Decide each crewmate's deliverable and the evidence that proves it
   (a test run, a diff, a command output, a screenshot path).
4. Prefer 2-4 crewmates. More than 4 usually means the split is too fine or the
   plan is not ready. The tool accepts 1-6.

## The brief

One job per brief. Use this shape, in the user's language:

- **Goal**: one sentence, imperative.
- **Where**: the files, modules or directories in scope, with paths.
- **Boundaries**: what not to touch, which decisions are already made, which
  conventions to follow.
- **Deliverable**: the exact change or answer expected.
- **Evidence**: the commands to run and what output proves success.
- **Stop condition**: when to stop and ask, and what to report back.

Keep it concrete. A crewmate cannot ask you follow-up questions while it runs,
so any missing decision becomes a guess.

## The call

\`dispatch_crew\` with:

\`\`\`json
{
  "members": [
    {
      "name": "log-parser",
      "role": "parser",
      "brief": "Goal: ... Where: src/log/parse.ts ... Evidence: pnpm test log ...",
      "isolation": "worktree"
    }
  ]
}
\`\`\`

- \`name\`: 1-32 lowercase letters, digits or dashes, starting with a letter; it
  becomes the worktree name, the branch \`crew/<name>\`, and the name in the
  subagent tree. Unique within the call.
- \`role\`: a short label for the roster.
- \`isolation\`: \`"worktree"\` (default) gives the crewmate its own checkout at
  \`.agents/crew/<name>\` on branch \`crew/<name>\`. Use \`"none"\` when the job only
  reads files or lives outside a git repository.
- The call blocks until every crewmate settles, and returns per member
  \`status\`, \`summary\`, \`stopReason\`, \`branch\` and \`path\`. One failure does not
  cancel the others.

## After the call

Verify before you believe:

- Read each summary. Treat it as a claim, not a fact.
- For a worktree: \`git -C <repoRoot> log --oneline crew/<name>\` and
  \`git -C <repoRoot> diff HEAD...crew/<name>\` show the real change.
- Run the evidence command yourself when it is cheap.
- Integrate deliberately: merge the branch, cherry-pick, or open a pull request.
  Then \`git -C <repoRoot> worktree remove <path>\` and delete the branch once it
  is merged.

Re-dispatch only when the brief was wrong. Fixing a small miss yourself is
usually faster than another round trip.

## Reporting

The captain asked for an outcome, not a transcript. Report:

- what changed, in one or two sentences;
- the evidence (test names, counts, diffstat, paths);
- what remains, if anything.

When the delivery is ready to look at and nothing is being asked, send a note
card with \`propose_action\` (\`action: "note"\`) if the decision-cards skill is
available. When a real choice remains, send one decide card with 2-3 options.
Never paste a crewmate's full log into the answer.
`

/**
 * Run one git command in a repository.
 * @param root - repository root.
 * @param args - git arguments after the repository.
 * @param signal - caller cancellation.
 * @returns trimmed stdout.
 */
async function git(root, args, signal) {
  const { stdout } = await runFile('git', ['-C', root, ...args], {
    signal,
    maxBuffer: 8 * 1024 * 1024,
    windowsHide: true,
  })
  return stdout.trim()
}

/**
 * Find the repository root that contains a directory.
 * @param cwd - an absolute directory.
 * @param signal - caller cancellation.
 * @returns the root, or undefined when the directory is not in a work tree.
 */
async function repositoryRoot(cwd, signal) {
  try {
    const root = await git(cwd, ['rev-parse', '--show-toplevel'], signal)
    return root === '' ? undefined : resolve(root)
  } catch {
    return undefined
  }
}

/**
 * Keep `.agents/` out of `git status` without touching the tracked .gitignore.
 * @param root - repository root.
 * @param signal - caller cancellation.
 */
async function ignoreCrewDirectory(root, signal) {
  try {
    const excludePath = resolve(root, await git(root, ['rev-parse', '--git-path', 'info/exclude'], signal))
    let existing = ''
    try {
      existing = await readFile(excludePath, 'utf8')
    } catch {
      // A missing exclude file is created below.
    }
    const lines = existing.split('\n').map(line => line.trim())
    if (lines.includes(EXCLUDE_ENTRY) || lines.includes('.agents')) return
    await mkdir(dirname(excludePath), { recursive: true })
    const separator = existing === '' || existing.endsWith('\n') ? '' : '\n'
    await appendFile(excludePath, `${separator}${EXCLUDE_ENTRY}\n`)
  } catch {
    // An exclude entry is a convenience; the worktree still works without it.
  }
}

/**
 * Create one crewmate worktree on its own branch.
 * @param root - repository root.
 * @param memberName - crewmate name.
 * @param signal - caller cancellation.
 * @returns the checkout path and branch.
 */
async function createWorktree(root, memberName, signal) {
  const checkout = join(root, WORKTREE_DIR, memberName)
  const branch = `crew/${memberName}`
  await ignoreCrewDirectory(root, signal)
  await git(root, ['worktree', 'add', '-b', branch, checkout, 'HEAD'], signal)
  return { path: checkout, branch }
}

/**
 * Join a subagent's content blocks into one bounded report.
 * @param result - settled subagent result.
 * @returns the text the first mate reads.
 */
function summarize(result) {
  const blocks = result !== null && typeof result === 'object' && Array.isArray(result.output) ? result.output : []
  const text = blocks
    .filter(block => block !== null && typeof block === 'object' && block.type === 'text' && typeof block.text === 'string')
    .map(block => block.text)
    .join('\n')
    .trim()
  if (text === '') return '(no report text)'
  return text.length <= MAX_SUMMARY ? text : `${text.slice(0, MAX_SUMMARY)}\n…[report truncated]`
}

/**
 * Validate one member before any work starts.
 * @param raw - untrusted member entry.
 * @param index - position for the error message.
 * @returns normalized member or a throwable message.
 */
function parseMember(raw, index) {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error(`members[${index}] must be an object`)
  }
  const name = typeof raw.name === 'string' ? raw.name.trim() : ''
  if (!NAME_PATTERN.test(name)) {
    throw new Error(`members[${index}].name must be 1-32 lowercase letters, digits or dashes starting with a letter`)
  }
  const brief = typeof raw.brief === 'string' ? raw.brief.trim() : ''
  if (brief === '') throw new Error(`members[${index}].brief must not be blank`)
  if (brief.length > MAX_BRIEF) throw new Error(`members[${index}].brief must be at most ${MAX_BRIEF} characters`)
  const role = typeof raw.role === 'string' ? raw.role.trim().slice(0, MAX_ROLE) : ''
  const isolation = raw.isolation === 'none' ? 'none' : 'worktree'
  return { name, brief, role: role === '' ? name : role, isolation }
}

/**
 * Run one crewmate to completion in the directory it was given.
 * @param ctx - Host plugin context.
 * @param exec - incoming tool execution (parent agent, signal).
 * @param member - normalized member.
 * @param cwd - absolute working directory for the child.
 * @returns a settled row for the tool result.
 */
async function runCrewmate(ctx, exec, member, cwd, memberPreset) {
  const row = {
    name: member.name,
    role: member.role,
    status: 'failed',
    branch: '',
    path: cwd,
    summary: '',
    sessionId: '',
  }
  let activation
  try {
    activation = await ctx.subagents.startActivation({
      provider: 'spawn',
      name: member.name,
      label: member.role,
      parent: exec.agent,
      // Without this the child composes the parent's preset, so a cookbook-style
      // read-only parent would hand its crewmates the same empty toolbox.
      ...(memberPreset === '' ? {} : { agentPreset: memberPreset }),
      prompt: [{ type: 'text', text: member.brief }],
      cwd,
      signal: exec.signal,
      delivery: 'caller',
    })
  } catch (error) {
    row.summary = `Could not start: ${error instanceof Error ? error.message : String(error)}`
    return row
  }
  // The child's session id lets the crew panel link straight to its transcript.
  if (typeof activation.childId === 'string') row.sessionId = activation.childId
  try {
    const result = await activation.result
    const stopReason = result !== null && typeof result === 'object' ? result.stopReason : undefined
    row.status = stopReason === 'completed' ? 'completed' : 'stopped'
    const diagnostic = result !== null && typeof result === 'object' && typeof result.diagnostic === 'string'
      ? result.diagnostic.trim()
      : ''
    row.summary = diagnostic === '' ? summarize(result) : `${summarize(result)}\n${diagnostic}`
    if (stopReason !== undefined) row.stopReason = String(stopReason)
  } catch (error) {
    row.summary = `Crewmate failed: ${error instanceof Error ? error.message : String(error)}`
  }
  return row
}

/**
 * Register the crew tool, its skill and the prompt line for the plugin lifetime.
 * @param ctx - Host plugin context.
 * @param config - optional plugin config; `memberPreset` names the agent preset
 *   each crewmate mounts (`""` inherits the parent composition, the pre-0.2.1
 *   behaviour that silently disabled crewmates inside a read-only preset).
 */
export function apply(ctx, config) {
  const configured = typeof config?.memberPreset === 'string' ? config.memberPreset.trim() : undefined
  const memberPreset = configured === undefined ? DEFAULT_MEMBER_PRESET : configured
  ctx.tools.register({
    name: 'dispatch_crew',
    description: 'Hand independent pieces of work to a crew of subagents at once. Each member gets its own brief as '
      + 'the child\'s first message, and by default its own git worktree (branch crew/<name> under .agents/crew) so '
      + 'checkouts never collide. Crewmates mount the "' + (memberPreset === '' ? 'parent' : memberPreset) + '" agent '
      + 'preset, so they can write files and run commands even when this session cannot. The call blocks until every '
      + 'member settles and returns per member status, summary, stopReason, branch and path; one failure does not '
      + 'cancel the others. Load the first-mate skill first for the brief template and the split rules.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        members: {
          type: 'array',
          description: '1-6 crewmates, each with one job; names must be unique.',
          minItems: 1,
          maxItems: MAX_MEMBERS,
          items: {
            type: 'object',
            additionalProperties: false,
            properties: {
              name: {
                type: 'string',
                description: '1-32 lowercase letters, digits or dashes starting with a letter; '
                  + 'also the worktree name, branch crew/<name> and the subagent name.',
              },
              role: {
                type: 'string',
                description: 'Short roster label, such as parser, renderer, tests.',
              },
              brief: {
                type: 'string',
                description: 'The whole handover: goal, where, boundaries, deliverable, evidence, stop condition. '
                  + 'The child does not see this conversation.',
              },
              isolation: {
                type: 'string',
                enum: ['worktree', 'none'],
                description: 'worktree (default) gives a private checkout at .agents/crew/<name> when the directory '
                  + 'is a git work tree; none shares the current directory.',
              },
            },
            required: ['name', 'brief'],
          },
        },
      },
      required: ['members'],
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        required: ['isolated', 'crew'],
        properties: {
          isolated: { type: 'boolean' },
          repoRoot: { type: 'string' },
          crew: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['name', 'role', 'status', 'summary', 'path'],
              properties: {
                name: { type: 'string' },
                role: { type: 'string' },
                status: { type: 'string' },
                summary: { type: 'string' },
                branch: { type: 'string' },
                path: { type: 'string' },
                sessionId: { type: 'string' },
                stopReason: { type: 'string' },
              },
            },
          },
        },
      },
      render: (_args, value) => {
        // A single JSON document: the model reads the same rows the Crew panel
        // parses, so a member's evidence never depends on prose formatting.
        return [{ type: 'text', text: JSON.stringify(value, null, 2) }]
      },
    },
    async execute(args, exec) {
      if (exec.agent === undefined) throw new Error('dispatch_crew requires a calling agent')
      if (args === null || typeof args !== 'object' || Array.isArray(args)) throw new Error('arguments must be an object')
      const rawMembers = Array.isArray(args.members) ? args.members : []
      if (rawMembers.length === 0) throw new Error('members must contain at least one crewmate')
      if (rawMembers.length > MAX_MEMBERS) throw new Error(`members may contain at most ${MAX_MEMBERS} crewmates`)

      const members = rawMembers.map(parseMember)
      const names = new Set()
      for (const member of members) {
        if (names.has(member.name)) throw new Error(`duplicate crewmate name: ${member.name}`)
        names.add(member.name)
      }

      const startDirectory = ctx.workingDirectory.get(exec.agent.session)
      const root = members.some(member => member.isolation === 'worktree')
        ? await repositoryRoot(startDirectory, exec.signal)
        : undefined

      const rows = []
      // Worktrees are created one at a time: `git worktree add` writes the shared
      // repository metadata, and racing it would lose the index lock.
      for (const member of members) {
        let cwd = startDirectory
        let branch = ''
        if (member.isolation === 'worktree' && root !== undefined) {
          try {
            const checkout = await createWorktree(root, member.name, exec.signal)
            cwd = checkout.path
            branch = checkout.branch
          } catch (error) {
            const reason = error instanceof Error ? error.message : String(error)
            rows.push({ member, cwd: startDirectory, branch, failure: `Could not create a worktree: ${reason}` })
            continue
          }
        }
        rows.push({ member, cwd, branch })
      }

      const settled = await Promise.all(rows.map(async (entry) => {
        if (entry.failure !== undefined) {
          return {
            name: entry.member.name,
            role: entry.member.role,
            status: 'failed',
            summary: entry.failure,
            path: entry.cwd,
          }
        }
        const row = await runCrewmate(ctx, exec, entry.member, entry.cwd, memberPreset)
        if (entry.branch !== '') row.branch = entry.branch
        row.path = entry.cwd
        return row
      }))

      const ordered = settled.map((row) => {
        const output = {
          name: row.name,
          role: row.role,
          status: row.status,
          summary: row.summary,
          path: row.path,
        }
        if (row.branch !== '' && row.branch !== undefined) output.branch = row.branch
        if (row.sessionId !== '' && row.sessionId !== undefined) output.sessionId = row.sessionId
        if (row.stopReason !== undefined) output.stopReason = row.stopReason
        return output
      })

      const isolated = ordered.some(row => typeof row.branch === 'string' && row.branch !== '')
      const result = { isolated, crew: ordered }
      if (root !== undefined) result.repoRoot = root
      return result
    },
  })

  const candidate = {
    name: SKILL_NAME,
    description: SKILL_DESCRIPTION,
    provider: SKILL_PROVIDER,
    source: 'bundled',
    rank: BUNDLED_SKILL_RANK,
    locator: null,
    invocation: { modelInvocable: true, userInvocable: false },
  }
  ctx.skills.registerProvider(() => ({
    name: SKILL_PROVIDER,
    list: () => Promise.resolve([candidate]),
    get: () => {
      const { rank: _rank, locator: _locator, ...summary } = candidate
      return Promise.resolve({ ...summary, content: SKILL_CONTENT })
    },
  }))

  ctx.systemPrompt.section({
    name: 'first-mate',
    order: 701,
    text: 'When a request splits into independent pieces, load the `first-mate` skill and hand them to crewmates '
      + 'with `dispatch_crew` instead of doing everything in this conversation. Each crewmate gets one brief and, '
      + 'in a git repository, its own worktree. Verify the returned summaries against the diffs before reporting, '
      + 'and report the outcome as one short answer with its evidence — never as a crewmate transcript.',
  })
}
