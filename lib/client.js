/**
 * dsh-first-mate — the browser half.
 *
 * One surface: a Crew tab in the right Sidebar, opened from a header button.
 * It reads the Session's Trajectory (no host remote): every settled
 * `dispatch_crew` result contributes a run, and a still-running call is a run
 * whose members are pending. Each row carries the same evidence the model got:
 * member, role, status, branch, worktree path and summary.
 */
window.__ModuleLoader__.load({
  id: 'dsh-first-mate',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const NS = 'dsh-first-mate'
    const TAB_ID = 'dsh-first-mate/crew'
    const TAB_KIND = 'firstMateCrew'
    const TOOL = 'dispatch_crew'

    const en = {
      tab: 'Crew',
      open: 'Open the crew',
      title: 'Crew',
      lead: 'Each member works one brief in its own working copy.',
      empty: 'No crew yet',
      emptyHint: 'Ask the lead to split independent pieces; it hands each to a crewmate through dispatch_crew.',
      running: 'running',
      preparing: 'preparing',
      completed: 'done',
      stopped: 'stopped',
      failed: 'failed',
      shared: 'shared directory',
      isolated: 'isolated worktrees',
      members: 'members',
      membersOne: 'member',
      runs: 'runs',
      runsOne: 'run',
      noEvidence: 'No evidence returned.',
      openHint: 'Merge after reading the diff',
      openTranscript: 'Open transcript',
    }
    const zh = {
      tab: '船员',
      open: '打开船员面板',
      title: '船员',
      lead: '每个成员拿着一份 brief，在自己的工作副本里干活。',
      empty: '还没有船员',
      emptyHint: '让大副把独立的部分拆开，用 dispatch_crew 逐个交出去。',
      running: '进行中',
      preparing: '准备中',
      completed: '完成',
      stopped: '停止',
      failed: '失败',
      shared: '共享目录',
      isolated: '独立 worktree',
      members: '名成员',
      membersOne: '名成员',
      runs: '次分派',
      runsOne: '次分派',
      noEvidence: '没有返回证据。',
      openHint: '先看 diff 再合并',
      openTranscript: '查看会话',
    }

    const CSS = `
.fm-crew{display:flex;flex-direction:column;height:100%;min-height:0;color:var(--dsw-alias-label-primary,#e8ecf4);background:var(--dsw-alias-bg-base,#0f1117);font:inherit}
.fm-crew-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:16px 16px 12px;border-bottom:.5px solid var(--dsw-alias-border-l2,#303845)}
.fm-crew-head h2{margin:0;font-size:15px;line-height:22px;font-weight:600;letter-spacing:-.01em}
.fm-crew-head p{margin:4px 0 0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary,#7d8699)}
.fm-crew-count{flex:none;display:inline-flex;align-items:center;gap:6px;height:24px;padding:0 8px;border:.5px solid var(--dsw-alias-border-l2,#303845);border-radius:999px;color:var(--dsw-alias-label-secondary,#a7b0c4);font-size:11px;font-variant-numeric:tabular-nums}
.fm-crew-count b{color:var(--dsw-alias-label-primary,#e8ecf4);font-weight:600}
.fm-crew-scroll{flex:1;min-height:0;overflow-y:auto;padding:12px 16px 24px;display:flex;flex-direction:column;gap:12px}
.fm-run{border:.5px solid var(--dsw-alias-border-l1,#252b38);border-radius:var(--dsw-radius-lg);background:var(--dsw-alias-bg-layer-1,#151923);overflow:hidden}
.fm-run[data-live="true"]{border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary,#7aa7ff) 45%,var(--dsw-alias-border-l1,#252b38))}
.fm-run-head{display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:.5px solid var(--dsw-alias-border-l1,#252b38);background:var(--dsw-alias-bg-layer-2,#1a1f2b)}
.fm-run-time{font-family:var(--ds-font-family-code);font-size:11px;color:var(--dsw-alias-label-tertiary,#7d8699);font-variant-numeric:tabular-nums}
.fm-run-meta{flex:1;min-width:0;font-size:11.5px;color:var(--dsw-alias-label-secondary,#a7b0c4);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fm-phase{flex:none;display:inline-flex;align-items:center;gap:5px;height:20px;padding:0 7px;border-radius:999px;font-size:11px;line-height:1;background:var(--dsw-alias-bg-layer-3,#232a38);color:var(--dsw-alias-label-secondary,#a7b0c4)}
.fm-phase[data-phase="running"]{background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#7aa7ff) 14%,transparent);color:var(--dsw-alias-state-business-primary,#7aa7ff)}
.fm-phase[data-phase="completed"]{background:color-mix(in srgb,var(--dsw-alias-state-success-primary,#5ecf8f) 14%,transparent);color:var(--dsw-alias-state-success-primary,#5ecf8f)}
.fm-phase[data-phase="failed"]{background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#ff6b6b) 14%,transparent);color:var(--dsw-alias-state-error-primary,#ff6b6b)}
.fm-members{list-style:none;margin:0;padding:0}
.fm-member{display:grid;grid-template-columns:8px minmax(0,1fr);gap:10px;padding:11px 12px}
.fm-member+.fm-member{border-top:.5px solid var(--dsw-alias-border-l1,#252b38)}
.fm-dot{width:7px;height:7px;margin-top:5px;border-radius:50%;background:var(--dsw-alias-label-tertiary,#7d8699);box-shadow:0 0 0 3px color-mix(in srgb,var(--dsw-alias-label-tertiary,#7d8699) 12%,transparent)}
.fm-member[data-status="running"] .fm-dot{background:var(--dsw-alias-state-business-primary,#7aa7ff);box-shadow:0 0 0 3px color-mix(in srgb,var(--dsw-alias-state-business-primary,#7aa7ff) 16%,transparent);animation:fm-pulse 1.6s ease-in-out infinite}
.fm-member[data-status="completed"] .fm-dot{background:var(--dsw-alias-state-success-primary,#5ecf8f)}
.fm-member[data-status="stopped"] .fm-dot{background:var(--dsw-alias-state-warn-label,#e0b45c)}
.fm-member[data-status="failed"] .fm-dot{background:var(--dsw-alias-state-error-primary,#ff6b6b)}
.fm-member[data-link="true"]{cursor:pointer;transition:background .12s ease}
.fm-member[data-link="true"]:hover{background:var(--dsw-alias-bg-layer-3,#232a38)}
.fm-member[data-link="true"]:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#7aa7ff);outline-offset:-2px}
.fm-open{flex:none;margin-left:2px;font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary,#7d8699)}
@keyframes fm-pulse{0%,100%{opacity:1}50%{opacity:.35}}
.fm-member-name{display:flex;align-items:center;gap:7px;min-width:0}
.fm-member-name code{font-family:var(--ds-font-family-code);font-size:12px;color:var(--dsw-alias-label-primary,#e8ecf4);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fm-role{flex:none;max-width:140px;padding:0 6px;border-radius:4px;background:var(--dsw-alias-bg-layer-3,#232a38);color:var(--dsw-alias-label-secondary,#a7b0c4);font-size:10.5px;line-height:16px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fm-status{margin-left:auto;flex:none;font-size:10.5px;color:var(--dsw-alias-label-tertiary,#7d8699);text-transform:none}
.fm-where{margin-top:3px;font-family:var(--ds-font-family-code);font-size:10.5px;line-height:16px;color:var(--dsw-alias-label-tertiary,#7d8699);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fm-summary{margin:5px 0 0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary,#a7b0c4);display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;white-space:pre-wrap;word-break:break-word}
.fm-crew-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;height:100%;min-height:220px;padding:24px;text-align:center}
.fm-crew-empty svg{color:var(--dsw-alias-label-tertiary,#7d8699);opacity:.7}
.fm-crew-empty strong{font-size:13px;font-weight:500;color:var(--dsw-alias-label-secondary,#a7b0c4)}
.fm-crew-empty p{max-width:280px;margin:0;font-size:12px;line-height:19px;color:var(--dsw-alias-label-tertiary,#7d8699)}
.fm-crew-empty code{font-family:var(--ds-font-family-code);font-size:11px;color:var(--dsw-alias-label-secondary,#a7b0c4);background:var(--dsw-alias-bg-layer-3,#232a38);padding:1px 5px;border-radius:4px}
.fm-crew-foot{padding:10px 16px 14px;border-top:.5px solid var(--dsw-alias-border-l2,#303845);font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary,#7d8699);display:flex;align-items:center;gap:6px}
.fm-crew-btn{display:inline-flex;align-items:center;gap:5px;height:26px;padding:0 7px;border:0;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-secondary,#a7b0c4);cursor:pointer;font:inherit;font-size:12px}
.fm-crew-btn:hover{background:var(--dsw-alias-interactive-bg-hover,#232a38);color:var(--dsw-alias-label-primary,#e8ecf4)}
.fm-crew-btn:focus-visible{outline:none;box-shadow:inset 0 0 0 2px var(--dsw-alias-state-business-primary,#7aa7ff)}
.fm-crew-btn b{font-family:var(--ds-font-family-code);font-size:10px;font-weight:600;color:var(--dsw-alias-state-business-primary,#7aa7ff)}
.fm-crew-btn svg{flex:none}
`

    function ensureStyle() {
      if (typeof document === 'undefined' || document.querySelector('style[data-plugin="dsh-first-mate"]') !== null) return
      const style = document.createElement('style')
      style.setAttribute('data-plugin', 'dsh-first-mate')
      style.textContent = CSS
      document.head.appendChild(style)
    }

    const str = value => typeof value === 'string' ? value : ''
    const parse = text => { try { return JSON.parse(text) } catch { return undefined } }

    function statusOf(value) {
      const status = str(value)
      return status === 'completed' || status === 'stopped' || status === 'failed' ? status : 'completed'
    }

    /** Members from one dispatch_crew argument document. */
    function membersFromArgs(raw) {
      const args = typeof raw === 'string' ? parse(raw) : undefined
      if (args === undefined || !Array.isArray(args.members)) return []
      return args.members.map(member => ({
        name: str(member?.name),
        role: str(member?.role),
        isolation: member?.isolation === 'none' ? 'none' : 'worktree',
      })).filter(member => member.name !== '')
    }

    /** The tool result JSON, or a plain-text fallback when an older result has no JSON. */
    function resultFromNode(node) {
      const text = Array.isArray(node.content)
        ? node.content.filter(block => block?.type === 'text').map(block => block.text).join('\n')
        : ''
      const value = parse(text)
      if (value !== undefined && Array.isArray(value.crew)) {
        return { isolated: value.isolated === true, repoRoot: str(value.repoRoot), rows: value.crew }
      }
      return {
        isolated: false,
        repoRoot: '',
        rows: text.trim() === ''
          ? []
          : [{ name: '', role: '', status: 'completed', summary: text.trim().slice(0, 600) }],
      }
    }

    /** Completed runs (newest first) plus the dispatch still in flight. */
    function deriveRuns(eventNodes, runningCalls) {
      const runs = []
      const seen = new Set()
      for (const node of eventNodes ?? []) {
        if (node?.kind !== 'tool-result' || node.name !== TOOL) continue
        const argsRaw = str(node.call?.argsRaw)
        const members = membersFromArgs(argsRaw)
        const result = node.isError === true
          ? { isolated: false, repoRoot: '', rows: [] }
          : resultFromNode(node)
        const rowsByName = new Map(result.rows.filter(row => str(row.name) !== '').map(row => [str(row.name), row]))
        const crew = (members.length > 0 ? members : result.rows.map(row => ({ name: str(row.name), role: str(row.role), isolation: 'worktree' })))
          .map(member => {
            const row = rowsByName.get(member.name)
            return {
              name: member.name,
              role: member.role || str(row?.role),
              status: node.isError === true ? 'failed' : statusOf(row?.status),
              summary: str(row?.summary) || (node.isError === true ? str(node.error?.reason) : ''),
              branch: str(row?.branch),
              path: str(row?.path),
              sessionId: str(row?.sessionId),
              stopReason: str(row?.stopReason),
            }
          })
        runs.push({
          id: node.callId,
          startedAt: node.callTime ?? node.time,
          finishedAt: node.time,
          phase: node.isError === true || crew.some(member => member.status === 'failed') ? 'failed' : 'completed',
          isolated: result.isolated,
          repoRoot: result.repoRoot,
          crew,
          live: false,
        })
        seen.add(node.callId)
      }
      for (const call of runningCalls ?? []) {
        if (call?.name !== TOOL || seen.has(call.callId)) continue
        const members = membersFromArgs(call.argsRaw)
        runs.push({
          id: call.callId,
          startedAt: call.time,
          finishedAt: undefined,
          phase: call.phase === 'preparing' ? 'preparing' : 'running',
          isolated: members.some(member => member.isolation === 'worktree'),
          repoRoot: '',
          crew: members.map(member => ({
            name: member.name,
            role: member.role,
            status: 'running',
            summary: '',
            branch: '',
            path: '',
            sessionId: '',
            stopReason: '',
          })),
          live: true,
        })
      }
      return runs.sort((left, right) => (right.startedAt ?? 0) - (left.startedAt ?? 0))
    }

    // A dictionary fallback used only when the slot did not bind `t`: follow the
    // browser's language instead of always answering in Chinese.
    const fallbackDict = (typeof navigator !== 'undefined' && !String(navigator.language ?? '').toLowerCase().startsWith('zh')) ? en : zh
    const fallback = key => fallbackDict[key] ?? key

    function formatDuration(startedAt, finishedAt) {
      if (typeof startedAt !== 'number' || typeof finishedAt !== 'number' || finishedAt <= startedAt) return ''
      const seconds = Math.round((finishedAt - startedAt) / 1000)
      if (seconds < 60) return seconds + 's'
      const minutes = Math.floor(seconds / 60)
      const rest = seconds % 60
      return rest === 0 ? minutes + 'm' : minutes + 'm' + rest + 's'
    }

    // The browser's own locale, as the shipped panels do: a slot body is not
    // handed the display language, and hard-coding zh-CN ignored it anyway.
    function formatTime(value) {
      if (typeof value !== 'number') return ''
      try {
        return new Date(value).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
      } catch {
        return ''
      }
    }

    // Mirrors the shipped subagent panel's address format, so the sidebar opens
    // a crewmate's transcript in a pane of its own.
    function subagentChatAddress(parentSessionId, childSessionId, mode) {
      const query = '?parent=' + encodeURIComponent(parentSessionId) + '&mode=' + encodeURIComponent(mode)
      return 'dsh-resource://subagentchat/session/' + encodeURIComponent(childSessionId) + query
    }

    function Member({ member, t, onOpen }) {
      const status = member.status
      const summary = member.summary !== '' ? member.summary : (status === 'failed' ? t('noEvidence') : '')
      const link = typeof onOpen === 'function' && member.sessionId !== ''
      const open = () => onOpen(member.sessionId)
      return h('li', {
        className: 'fm-member',
        'data-status': status,
        'data-link': link ? 'true' : 'false',
        ...(link
          ? {
              role: 'button',
              tabIndex: 0,
              title: t('openTranscript'),
              onClick: open,
              onKeyDown: event => {
                if (event.key !== 'Enter' && event.key !== ' ') return
                event.preventDefault()
                open()
              },
            }
          : {}),
      },
        h('span', { className: 'fm-dot', 'aria-hidden': 'true' }),
        h('div', { style: { minWidth: 0 } },
          h('div', { className: 'fm-member-name' },
            h('code', null, member.name),
            member.role !== '' ? h('span', { className: 'fm-role' }, member.role) : null,
            h('span', { className: 'fm-status' }, t(status === 'running' ? 'running' : status)),
            link ? h('span', { className: 'fm-open', 'aria-hidden': 'true' }, '›') : null),
          member.branch !== '' || member.path !== ''
            ? h('div', { className: 'fm-where', title: member.branch ? member.branch + ' · ' + member.path : member.path },
                member.branch !== '' ? member.branch + ' · ' : '', member.path)
            : null,
          summary !== '' ? h('p', { className: 'fm-summary' }, summary) : null))
    }

    function Run({ run, t, onOpen }) {
      const phase = run.phase === 'preparing' ? 'running' : run.phase
      const label = run.phase === 'preparing' ? t('preparing') : t(phase)
      return h('section', { className: 'fm-run', 'data-live': run.live },
        h('header', { className: 'fm-run-head' },
          h('span', { className: 'fm-run-time' }, formatTime(run.startedAt)),
          h('span', { className: 'fm-run-meta' },
            run.crew.length, ' ', t(run.crew.length === 1 ? 'membersOne' : 'members'),
            ' · ', run.isolated ? t('isolated') : t('shared'),
            formatDuration(run.startedAt, run.finishedAt) !== ''
              ? ' · ' + formatDuration(run.startedAt, run.finishedAt)
              : ''),
          h('span', { className: 'fm-phase', 'data-phase': phase === 'running' ? 'running' : run.phase }, label)),
        h('ul', { className: 'fm-members' },
          ...run.crew.map(member => h(Member, { key: member.name, member, t, onOpen }))))
    }

    function CrewTab(props) {
      const { useTrajectory, t = fallback, openChild } = props
      const parentSessionId = typeof props.sessionId === 'string' ? props.sessionId : ''
      const onOpen = parentSessionId !== '' && typeof openChild === 'function'
        ? childSessionId => openChild(parentSessionId, childSessionId)
        : undefined
      const eventNodes = useTrajectory ? useTrajectory(snapshot => snapshot.eventNodes) : []
      const runningCalls = useTrajectory ? useTrajectory(snapshot => snapshot.runningCalls) : []
      const runs = React.useMemo(() => deriveRuns(eventNodes, runningCalls), [eventNodes, runningCalls])
      return h('div', { className: 'fm-crew' },
        h('header', { className: 'fm-crew-head' },
          h('div', null,
            h('h2', null, t('title')),
            h('p', null, t('lead'))),
          h('span', { className: 'fm-crew-count' }, h('b', null, String(runs.length)), t(runs.length === 1 ? 'runsOne' : 'runs'))),
        runs.length === 0
          ? h('div', { className: 'fm-crew-empty' },
              h(Compass, { size: 30 }),
              h('strong', null, t('empty')),
              h('p', null, t('emptyHint')),
              h('p', null, h('code', null, TOOL)))
          : h('div', { className: 'fm-crew-scroll' }, ...runs.map(run => h(Run, { key: run.id, run, t, onOpen }))),
        h('footer', { className: 'fm-crew-foot' },
          h(Compass, { size: 12 }), t('openHint')))
    }

    function CrewButton(props) {
      const { t = fallback } = props
      const runningCalls = props.useTrajectory ? props.useTrajectory(snapshot => snapshot.runningCalls) : []
      const active = (runningCalls ?? []).filter(call => call?.name === TOOL).length
      const openTab = props.openTab
      return h('button', {
        type: 'button',
        className: 'fm-crew-btn',
        title: t('open'),
        'aria-label': t('open'),
        onClick: () => openTab?.(),
      }, h(Compass, { size: 14 }), t('tab'), active > 0 ? h('b', null, String(active)) : null)
    }

    function Compass({ size = 16 }) {
      return h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': 'true',
      },
        h('circle', { cx: 12, cy: 12, r: 9 }),
        h('path', { d: 'm15.5 8.5-2.1 4.9-4.9 2.1 2.1-4.9z' }))
    }

    function apply(ctx) {
      ensureStyle()
      // Dictionaries are a resource: keeping the disposer in an effect lets a hot
      // reload release the namespace again. Registering bare leaks it, and the
      // next reload of this half then throws "already has locale" — which took
      // the whole client half (crew tab and header button) down with it.
      ctx.effect(() => {
        try {
          return ctx.locale.register(NS, { en, zh })
        } catch (error) {
          console.warn('[dsh-first-mate] locale left over from an earlier load:', error)
          return () => {}
        }
      }, 'dsh-first-mate: locale')
      const t = ctx.locale.bind(NS)
      // The crewmate's session id is all the panel needs; its follow-up mode
      // comes from the parent's subagent catalog, defaulting to the one-shot
      // activation dispatch_crew always starts.
      const crewmateMode = (parentSessionId, childSessionId) => {
        try {
          const snapshot = ctx.sessions?.list?.getSnapshot?.()
          const catalog = snapshot?.projectionsBySession?.[parentSessionId]?.values?.subagentCatalog
          const hit = Array.isArray(catalog) ? catalog.find(item => item?.id === childSessionId) : undefined
          return typeof hit?.mode === 'string' && hit.mode !== '' ? hit.mode : 'one-shot'
        } catch {
          return 'one-shot'
        }
      }
      const openChild = (parentSessionId, childSessionId) => {
        if (parentSessionId === '' || childSessionId === '') return
        const address = subagentChatAddress(parentSessionId, childSessionId, crewmateMode(parentSessionId, childSessionId))
        ctx.sidebarRight.openResource(address, { kind: 'subagentchat', preferNewPane: true })
      }
      ctx.effect(() => ctx.sidebarRightTabs.register({
        id: TAB_ID,
        kind: TAB_KIND,
        priority: 'builtin',
        title: () => t('tab'),
      }), 'dsh-first-mate: crew tab type')
      ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
        name: 'sidebar.right.pane.tab',
        key: TAB_ID,
        locale: NS,
        inject: () => ({ openChild }),
      }, CrewTab))
      ctx.slots.inject('conversation.session.header.utilities', () => ctx.slots.register({
        name: 'conversation.session.header.utilities',
        id: 'first-mate-crew',
        order: -4,
        locale: NS,
        inject: () => ({ openTab: () => ctx.sidebarRight.openTab(TAB_KIND) }),
      }, CrewButton))
    }

    return { name: 'first-mate', inject: ['slots', 'locale', 'sidebarRightTabs', 'sidebarRight'], apply }
  },
})
