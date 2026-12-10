export type Commit = {
  hash: string
  short: string
  parents: string[]
  author: string
  age: string
  subject: string
  refs: string
}

export type Branch = {
  ref: string
  name: string
  isRemote: boolean
  time: number
  age: string
  upstream: string
  track: string
}

export type Tag = { name: string; age: string; short: string; subject: string }

export type FileChange = { status: string; path: string; from?: string }

export type GitData = {
  root: string
  branch: string
  upstream: string
  ahead: number
  behind: number
  base: string
  commits: Commit[]
  branches: Branch[]
  merged: string[]
  tags: Tag[]
  staged: FileChange[]
  unstaged: FileChange[]
  untracked: string[]
  error: string
}

export type Tab = 'log' | 'changes' | 'branches' | 'tags'

/** A diff view: the files of a selection and the diff of the open file. */
export type DiffView = {
  title: string
  files: FileChange[]
  file: string
  diff: string
}

export type PanelUi = {
  tab: Tab
  selected: string[]
  isMulti: boolean
  isAllBranches: boolean
  logLimit: number
  showStale: boolean
  showMerged: boolean
  branchFilter: string
  confirm: string
  renaming: string
  busy: string
  message: string
  view: DiffView
}

export type PushState = {
  target: string
  commits: Commit[]
  selected: string[]
  view: DiffView
}

declare module 'claude-code' {
  interface PluginState {
    'git-panel': {
      data: Shaped<GitData>
      ui: Shaped<PanelUi>
      push: Shaped<PushState>
    }
  }
}
