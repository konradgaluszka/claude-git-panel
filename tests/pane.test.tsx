import { expect, test } from 'claude-code/testing'

const PANE = {
  plugin: 'git-panel',
  component: 'Pane',
  requestId: 'git-panel',
  props: {
    title: 'Git',
    isFocused: false,
    bodyColumns: 80,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 40 },
    view: {},
  },
} as const

const commit = (hash: string, parent: string, subject: string) => ({
  hash, short: hash, parents: [parent], author: 'Ann', age: '1h ago', subject, refs: '',
})

const DATA = {
  root: '/repo', branch: 'main', upstream: 'origin/main', ahead: 2, behind: 0, base: 'main',
  commits: [commit('c2', 'c1', 'second'), commit('c1', 'c0', 'first')],
  branches: [], merged: [], tags: [], staged: [], unstaged: [{ status: 'M', path: 'a.ts' }], untracked: [], error: '',
}

test('the log tab lists commits and the toolbar on every surface', async ($, on) => {
  on('clock.now', () => ({ value: 1_765_000_000_000 }))
  on('state.get', (_, e, next) =>
    e.key === 'data' ? { value: { value: { shape: 'data-1', value: DATA }, version: 1 } } : next(e),
  )
  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect((await ui.find({ type: 'Text', text: /⎇ main/ }))?.text).toBe('⎇ main')
    expect(await ui.find({ key: 'c:c2' })).toBeDefined()
    expect(await ui.find({ key: 'tab:changes' })).toBeDefined()
    await ui.unmount()
  }
})

test('the band shows branch, sync state and actions', async ($, on) => {
  on('state.get', (_, e, next) =>
    e.key === 'data' ? { value: { value: { shape: 'data-1', value: DATA }, version: 1 } } : next(e),
  )
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({
      plugin: 'git-panel',
      component: 'AbovePrompt',
      surface,
      props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 10, bodyColumns: 100, scroll: { offset: 0, bodyRows: 10 } },
    } as never)
    expect((await ui.find({ type: 'Text', text: /↑2/ }))?.text).toBe('↑2 ↓0')
    expect(await ui.find({ key: 'band:push' })).toBeDefined()
    await ui.unmount()
  }
})
