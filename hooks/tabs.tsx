// The four tabs of the git pane.
import { atom, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import type { Branch, GitData, PanelUi } from '../types'
import { act, openChange, openCommitFile, refresh, selectCommits } from './git'
import { isStale } from './parse'
import { INITIAL_UI } from './state'

const ui = atom({ plugin: 'git-panel', key: 'ui' } as const, INITIAL_UI, { shape: 'ui-1' })
import { commitRow, diffView, fileRow, type El } from './views'

type $ = EngineInterface

function setUi($: $, patch: Partial<PanelUi>) {
  return update($, ui, u => ({ ...u, ...patch }))
}

export function logTab(el: El, $: $, d: GitData, u: PanelUi) {
  const { Box, Button, Text } = el
  const toggle = (hash: string) => {
    const isIn = u.selected.includes(hash)
    const next = u.isMulti ? (isIn ? u.selected.filter(h => h !== hash) : [...u.selected, hash]) : isIn ? [] : [hash]

    return selectCommits($, next)
  }

  return (
    <Box flexDirection="column">
      <Box flexDirection="row" gap={1} flexWrap="wrap">
        <Button key="multi" onPress={() => setUi($, { isMulti: !u.isMulti })}>
          {u.isMulti ? 'Multi-select: on' : 'Multi-select: off'}
        </Button>
        <Button
          key="all"
          onPress={async () => {
            await setUi($, { isAllBranches: !u.isAllBranches })
            await refresh($)
          }}
        >
          {u.isAllBranches ? 'All branches' : 'Current branch'}
        </Button>
        {u.selected.length > 0 && <Button key="clear" label="Clear selection" onPress={() => selectCommits($, [])} />}
      </Box>
      <Text dimColor>
        {u.isMulti ? 'Click commits to add or remove them; the diff combines all selected.' : 'Click a commit to see its diff. Turn on multi-select to combine commits.'}
      </Text>
      <Box flexDirection="column" marginTop={1}>
        {d.commits.map(c => commitRow(el, 'c:', c, u.selected.includes(c.hash), () => toggle(c.hash)))}
        {d.commits.length >= u.logLimit && (
          <Button
            key="more"
            label="Load more"
            dimColor
            onPress={async () => {
              await setUi($, { logLimit: u.logLimit + 200 })
              await refresh($)
            }}
          />
        )}
      </Box>
      {u.selected.length > 0 && diffView(el, 'f:', u.view, path => openCommitFile($, path))}
    </Box>
  )
}

export function changesTab(el: El, $: $, d: GitData, u: PanelUi) {
  const { Box, Button, Text, Code } = el
  const isOpen = (kind: string, path: string) => u.view.title === `${kind}: ${path}`

  return (
    <Box flexDirection="column">
      <Box flexDirection="row" gap={1}>
        <Text bold>Staged ({d.staged.length})</Text>
        {d.staged.length > 0 && (
          <Button key="unstage-all" label="Unstage all" dimColor onPress={() => act($, 'Unstage all', ['restore', '--staged', '--', ':/'])} />
        )}
      </Box>
      {d.staged.map(f =>
        fileRow(el, `s:${f.path}`, f, isOpen('staged', f.path), () => openChange($, 'staged', f.path), {
          label: '−',
          onPress: () => act($, `Unstage ${f.path}`, ['restore', '--staged', '--', f.path]),
        }),
      )}
      <Box flexDirection="row" gap={1} marginTop={1}>
        <Text bold>Unstaged ({d.unstaged.length})</Text>
        {d.unstaged.length > 0 && <Button key="stage-all" label="Stage all" dimColor onPress={() => act($, 'Stage all', ['add', '-u', '--', ':/'])} />}
      </Box>
      {d.unstaged.map(f =>
        fileRow(el, `u:${f.path}`, f, isOpen('unstaged', f.path), () => openChange($, 'unstaged', f.path), {
          label: '+',
          onPress: () => act($, `Stage ${f.path}`, ['add', '--', f.path]),
        }),
      )}
      <Box flexDirection="row" gap={1} marginTop={1}>
        <Text bold>Untracked ({d.untracked.length})</Text>
      </Box>
      {d.untracked.map(path =>
        fileRow(el, `n:${path}`, { status: '?', path }, isOpen('untracked', path), () => openChange($, 'untracked', path), {
          label: '+',
          onPress: () => act($, `Add ${path}`, ['add', '--', path]),
        }),
      )}
      {u.view.title && u.view.files.length === 0 && (
        <Box flexDirection="column" marginTop={1}>
          <Text bold>{u.view.title}</Text>
          {u.view.diff ? <Code source={u.view.diff} path={u.view.file} format="diff" wrap="truncate-end" /> : <Text dimColor>No diff.</Text>}
        </Box>
      )}
    </Box>
  )
}

function branchRow(el: El, $: $, d: GitData, u: PanelUi, b: Branch, now: number) {
  const { Box, Button, Text, Input } = el
  const isCurrent = !b.isRemote && b.name === d.branch
  const tags = [
    isStale(b, now) ? 'stale' : '',
    !b.isRemote && d.merged.includes(b.name) && b.name !== d.base ? 'merged' : '',
  ].filter(Boolean)

  if (u.renaming === b.name) {
    return (
      <Input
        key={`rename:${b.name}`}
        label={`Rename ${b.name} to`}
        value={b.name}
        submitLabel="Rename"
        autoFocus
        onSubmit={async name => {
          await setUi($, { renaming: '' })
          if (name.trim() && name.trim() !== b.name) await act($, `Rename ${b.name} → ${name.trim()}`, ['branch', '-m', b.name, name.trim()])
        }}
      />
    )
  }

  const confirmKey = u.confirm === `del:${b.name}` || u.confirm === `force:${b.name}` ? u.confirm : ''

  return (
    <Box flexDirection="column">
      <Box flexDirection="row" gap={1} flexWrap="wrap">
        <Text color={isCurrent ? 'green' : undefined} bold={isCurrent}>
          {isCurrent ? '★ ' : '  '}
          {b.name}
        </Text>
        {b.upstream && !b.isRemote && <Text dimColor>→ {b.upstream} {b.track}</Text>}
        <Text dimColor>{b.age}</Text>
        {tags.map(tag => (
          <Text color="yellow">[{tag}]</Text>
        ))}
      </Box>
      {!isCurrent && (
        <Box flexDirection="row" gap={1} marginLeft={2}>
          <Button
            key={`co:${b.ref}`}
            label="Checkout"
            dimColor
            onPress={() => {
              const local = b.name.replace(/^[^/]+\//, '')
              const hasLocal = d.branches.some(x => !x.isRemote && x.name === local)
              const args = !b.isRemote ? ['switch', b.name] : hasLocal ? ['switch', local] : ['switch', '--track', b.name]

              return act($, `Checkout ${b.name}`, args)
            }}
          />
          {!b.isRemote && <Button key={`mv:${b.ref}`} label="Rename" dimColor onPress={() => setUi($, { renaming: b.name })} />}
          {!b.isRemote && !confirmKey && <Button key={`rm:${b.ref}`} label="Delete" dimColor onPress={() => setUi($, { confirm: `del:${b.name}` })} />}
          {confirmKey && (
            <Button
              key={`rm!:${b.ref}`}
              label={confirmKey.startsWith('force') ? 'Force delete (unmerged!)' : 'Confirm delete'}
              variant="primary"
              onPress={async () => {
                const isForce = confirmKey.startsWith('force')
                const ok = await act($, `Delete ${b.name}`, ['branch', isForce ? '-D' : '-d', b.name])
                if (!ok && !isForce) await setUi($, { confirm: `force:${b.name}` })
              }}
            />
          )}
          {confirmKey && <Button key={`rm-no:${b.ref}`} label="Cancel" dimColor onPress={() => setUi($, { confirm: '' })} />}
        </Box>
      )}
      {isCurrent && (
        <Box marginLeft={2}>
          <Button key={`mv:${b.ref}`} label="Rename" dimColor onPress={() => setUi($, { renaming: b.name })} />
        </Box>
      )}
    </Box>
  )
}

export function branchesTab(el: El, $: $, d: GitData, u: PanelUi, now: number) {
  const { Box, Button, Text, Input } = el
  const filter = u.branchFilter.toLowerCase()
  const isOld = (b: Branch) => {
    if (!b.isRemote && b.name === d.branch) return false
    const stale = isStale(b, now)
    const merged = !b.isRemote && d.merged.includes(b.name) && b.name !== d.base

    return (stale && !u.showStale) || (merged && !u.showMerged)
  }
  const matches = d.branches.filter(b => b.name.toLowerCase().includes(filter))
  const shown = matches.filter(b => !isOld(b))
  const staleCount = matches.filter(b => isStale(b, now) && !(!b.isRemote && b.name === d.branch)).length
  const mergedCount = matches.filter(b => !b.isRemote && d.merged.includes(b.name) && b.name !== d.base && b.name !== d.branch).length
  const local = shown.filter(b => !b.isRemote)
  const remote = shown.filter(b => b.isRemote)

  return (
    <Box flexDirection="column">
      <Input
        key="new-branch"
        label="New branch from HEAD"
        placeholder="feature/name"
        submitLabel="Create & checkout"
        onSubmit={name => name.trim() && act($, `Create ${name.trim()}`, ['switch', '-c', name.trim()])}
      />
      <Input key="filter" label="Filter" placeholder="branch name" value={u.branchFilter} onInput={v => setUi($, { branchFilter: v })} onSubmit={v => setUi($, { branchFilter: v })} />
      <Box flexDirection="row" gap={1} flexWrap="wrap" marginY={1}>
        <Button key="stale" onPress={() => setUi($, { showStale: !u.showStale })}>
          {u.showStale ? '✓' : '○'} Old: no commit in 30 days ({staleCount})
        </Button>
        <Button key="merged" onPress={() => setUi($, { showMerged: !u.showMerged })}>
          {u.showMerged ? '✓' : '○'} Merged into {d.base} ({mergedCount})
        </Button>
      </Box>
      <Text bold>Local ({local.length})</Text>
      {local.map(b => branchRow(el, $, d, u, b, now))}
      <Box marginTop={1}>
        <Text bold>Remote ({remote.length})</Text>
      </Box>
      {remote.map(b => branchRow(el, $, d, u, b, now))}
    </Box>
  )
}

export function tagsTab(el: El, $: $, d: GitData, u: PanelUi) {
  const { Box, Button, Text, Input } = el
  const at = u.selected.length === 1 ? d.commits.find(c => c.hash === u.selected[0]) : undefined

  return (
    <Box flexDirection="column">
      <Input
        key="new-tag"
        label={`New tag at ${at ? at.short + ' (selected commit)' : 'HEAD'}`}
        placeholder="v1.2.0  or  v1.2.0 release notes (annotated)"
        submitLabel="Create tag"
        onSubmit={text => {
          const [name = '', ...rest] = text.trim().split(/\s+/)
          if (!name) return
          const message = rest.join(' ')
          const args = message ? ['tag', '-a', name, '-m', message] : ['tag', name]

          return act($, `Tag ${name}`, at ? [...args, at.hash] : args)
        }}
      />
      <Box flexDirection="row" gap={1} marginY={1}>
        <Text bold>Tags ({d.tags.length})</Text>
        {d.tags.length > 0 && <Button key="push-tags" label="Push all tags" dimColor onPress={() => act($, 'Push tags', ['push', '--tags'], 300000)} />}
      </Box>
      {d.tags.map(t => (
        <Box flexDirection="column">
          <Box flexDirection="row" gap={1} flexWrap="wrap">
            <Text color="cyan">🏷 {t.name}</Text>
            <Text color="yellow">{t.short}</Text>
            <Text>{t.subject}</Text>
            <Text dimColor>{t.age}</Text>
          </Box>
          <Box flexDirection="row" gap={1} marginLeft={2}>
            <Button key={`tp:${t.name}`} label="Push" dimColor onPress={() => act($, `Push tag ${t.name}`, ['push', 'origin', `refs/tags/${t.name}`], 300000)} />
            {u.confirm === `tag:${t.name}` ? (
              <>
                <Button key={`td!:${t.name}`} label="Confirm delete (local)" variant="primary" onPress={() => act($, `Delete tag ${t.name}`, ['tag', '-d', t.name])} />
                <Button key={`td-no:${t.name}`} label="Cancel" dimColor onPress={() => setUi($, { confirm: '' })} />
              </>
            ) : (
              <Button key={`td:${t.name}`} label="Delete" dimColor onPress={() => setUi($, { confirm: `tag:${t.name}` })} />
            )}
          </Box>
        </Box>
      ))}
    </Box>
  )
}
