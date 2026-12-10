// Git panel: an IntelliJ-style Git tool window beside the chat.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { GitData, PanelUi, Tab } from '../types'
import { doPush, openPushFile, preparePush, refresh, act, selectPushCommits, setCwd } from './git'
import { EMPTY_DATA, EMPTY_PUSH, INITIAL_UI, PANE, PUSH_PANE } from './state'

const data = atom({ plugin: 'git-panel', key: 'data' } as const, EMPTY_DATA, { shape: 'data-1' })
const ui = atom({ plugin: 'git-panel', key: 'ui' } as const, INITIAL_UI, { shape: 'ui-1' })
const push = atom({ plugin: 'git-panel', key: 'push' } as const, EMPTY_PUSH, { shape: 'push-1' })
import { branchesTab, changesTab, logTab, tagsTab } from './tabs'
import { commitRow, diffView, type El } from './views'

type $ = EngineInterface

const TABS: { tab: Tab; label: string; hotkey: string }[] = [
  { tab: 'log', label: 'Log', hotkey: '1' },
  { tab: 'changes', label: 'Changes', hotkey: '2' },
  { tab: 'branches', label: 'Branches', hotkey: '3' },
  { tab: 'tags', label: 'Tags', hotkey: '4' },
]

async function openPanel($: $) {
  const opened = await $.ui.open({ id: PANE, title: 'Git' })
  void refresh($)

  return opened
}

async function openPush($: $) {
  await update($, ui, u => ({ ...u, busy: 'Collecting commits to push…' }))
  await preparePush($)
  await update($, ui, u => ({ ...u, busy: '' }))
  await $.ui.open({ id: PUSH_PANE, title: 'Push', focus: true, closeOnEscape: true, columns: 120 })
}

function toolbar(el: El, $: $, d: GitData, u: PanelUi) {
  const { Box, Button, Text } = el
  const changes = d.staged.length + d.unstaged.length + d.untracked.length

  return (
    <Box flexDirection="column">
      <Box flexDirection="row" gap={1} flexWrap="wrap">
        <Text bold color="green">⎇ {d.branch || '…'}</Text>
        {d.upstream ? (
          <Text dimColor>
            → {d.upstream} ↑{d.ahead} ↓{d.behind}
          </Text>
        ) : (
          d.branch && <Text color="yellow">no upstream</Text>
        )}
      </Box>
      <Box flexDirection="row" gap={1} flexWrap="wrap">
        <Button key="fetch" label="Fetch" hotkey="f" onPress={() => act($, 'Fetch', ['fetch', '--all', '--prune'], 300000)} />
        <Button key="pull" label="Pull" hotkey="l" onPress={() => act($, 'Pull', ['pull', '--ff-only'], 300000)} />
        <Button key="push" label={d.ahead > 0 || !d.upstream ? `Push ${d.ahead || ''}…`.replace('  ', ' ') : 'Push…'} hotkey="u" onPress={() => openPush($)} />
        <Button key="refresh" label="Refresh" hotkey="r" dimColor onPress={() => refresh($)} />
      </Box>
      <Box flexDirection="row" gap={1} marginTop={1}>
        {TABS.map(t => (
          <Button
            key={`tab:${t.tab}`}
            label={t.tab === 'changes' && changes > 0 ? `${t.label} (${changes})` : t.label}
            hotkey={t.hotkey}
            variant={u.tab === t.tab ? 'primary' : 'secondary'}
            onPress={() => update($, ui, x => ({ ...x, tab: t.tab, confirm: '', renaming: '' }))}
          />
        ))}
      </Box>
      {(u.busy || u.message) && (
        <Text color={u.busy ? 'yellow' : u.message.startsWith('✗') ? 'red' : 'green'} wrap="wrap">
          {u.busy || u.message}
        </Text>
      )}
    </Box>
  )
}

function pushPane(el: El, $: $) {
  return async () => {
    const p = await read($, push)
    const u = await read($, ui)
    const { Box, Button, Text } = el
    const toggle = (hash: string) =>
      selectPushCommits($, p.selected.includes(hash) ? p.selected.filter(h => h !== hash) : [...p.selected, hash])

    return (
      <Box flexDirection="column">
        <Text bold>
          Push {p.commits.length} commit{p.commits.length === 1 ? '' : 's'} to {p.target}
        </Text>
        {p.commits.length === 0 && <Text dimColor>Nothing to push.</Text>}
        <Text dimColor>Click commits to choose which ones the diff below combines. Push sends all of them.</Text>
        <Box flexDirection="column" marginY={1}>
          {p.commits.map(c => commitRow(el, 'pc:', c, p.selected.includes(c.hash), () => toggle(c.hash)))}
        </Box>
        <Box flexDirection="row" gap={1}>
          {p.commits.length > 0 && (
            <Button
              key="push-go"
              label="Push"
              variant="primary"
              onPress={async () => {
                await $.ui.close({ id: PUSH_PANE })
                await doPush($)
              }}
            />
          )}
          <Button key="push-cancel" label="Cancel" role="dismiss" onPress={() => $.ui.close({ id: PUSH_PANE })} />
        </Box>
        {u.busy && <Text color="yellow">{u.busy}</Text>}
        {p.selected.length > 0 && diffView(el, 'pf:', p.view, path => openPushFile($, path))}
      </Box>
    )
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    setCwd(e.cwd)
    await $.command.register({ name: 'git', description: 'Open the Git panel (log, diffs, branches, tags, changes)' })
    const started = await next(e)
    void refresh($)

    return started
  })

  // A row above the prompt: branch, sync state, changes and quick actions.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)
    const d = await read($, data)
    const u = await read($, ui)
    if (!d.branch || d.error) return next(e)
    const { Box, Button, Text } = $.ui.resolve(e)
    const changes = d.staged.length + d.unstaged.length + d.untracked.length

    return (
      <Box flexDirection="row" gap={1} flexWrap="wrap">
        <Text bold color="green">⎇ {d.branch}</Text>
        {d.upstream ? (
          <Text dimColor>
            ↑{d.ahead} ↓{d.behind}
          </Text>
        ) : (
          <Text color="yellow">no upstream</Text>
        )}
        <Text dimColor>· {changes === 0 ? 'clean' : `${changes} changed`}</Text>
        <Button key="band:git" label="Git" onPress={() => openPanel($)} />
        <Button key="band:fetch" label="Fetch" dimColor onPress={() => act($, 'Fetch', ['fetch', '--all', '--prune'], 300000)} />
        <Button key="band:pull" label="Pull" dimColor onPress={() => act($, 'Pull', ['pull', '--ff-only'], 300000)} />
        <Button key="band:push" label="Push…" dimColor onPress={() => openPush($)} />
        {(u.busy || u.message) && (
          <Text color={u.busy ? 'yellow' : u.message.startsWith('✗') ? 'red' : 'green'} wrap="truncate-end">
            {u.busy || u.message}
          </Text>
        )}
      </Box>
    )
  })

  on('command.run', { command: 'git' }, async $ => {
    const opened = await openPanel($)

    return { text: opened.isPlaced ? 'Git panel opened.' : 'Git panel opens when there is room.' }
  })

  // Claude's own git commands change what the panel shows.
  on('tool.call', { tool: 'Bash' }, async ($, e, next) => {
    const ran = await next(e)
    if (/\bgit\b/.test(e.command)) void refresh($)

    return ran
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const el = $.ui.resolve(e)
    const { Box, Text } = el
    const d = await read($, data)
    const u = await read($, ui)
    if (d.error) return <Text color="red">{d.error}</Text>
    const now = Math.floor((await $.clock.now()) / 1000)
    const body =
      u.tab === 'log'
        ? logTab(el, $, d, u)
        : u.tab === 'changes'
          ? changesTab(el, $, d, u)
          : u.tab === 'branches'
            ? branchesTab(el, $, d, u, now)
            : tagsTab(el, $, d, u)

    return (
      <Box flexDirection="column" gap={1}>
        {toolbar(el, $, d, u)}
        {body}
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: PUSH_PANE }, async ($, e) => pushPane($.ui.resolve(e), $)())
}
