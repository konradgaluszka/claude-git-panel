import type { DiffView, GitData, PanelUi, PushState } from '../types'

export const PANE = 'git-panel'
export const PUSH_PANE = 'git-push'

export const EMPTY_VIEW: DiffView = { title: '', files: [], file: '', diff: '' }

export const EMPTY_DATA: GitData = {
  root: '',
  branch: '',
  upstream: '',
  ahead: 0,
  behind: 0,
  base: 'master',
  commits: [],
  branches: [],
  merged: [],
  tags: [],
  staged: [],
  unstaged: [],
  untracked: [],
  error: '',
}

export const INITIAL_UI: PanelUi = {
  tab: 'log',
  selected: [],
  isMulti: false,
  isAllBranches: false,
  logLimit: 100,
  showStale: false,
  showMerged: false,
  branchFilter: '',
  confirm: '',
  renaming: '',
  busy: '',
  message: '',
  view: EMPTY_VIEW,
}

export const EMPTY_PUSH: PushState = { target: '', commits: [], selected: [], view: EMPTY_VIEW }

// Atoms are declared in each file that reads them (the validator follows
// atoms only within a file). Bump a shape when its type changes.
