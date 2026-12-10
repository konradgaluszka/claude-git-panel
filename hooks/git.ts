// Git commands and the actions the panel's buttons run.
import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import type { Commit, DiffView, FileChange } from '../types'
import {
  LOG_FORMAT,
  REF_FORMAT,
  TAG_FORMAT,
  chronological,
  clip,
  isContiguous,
  mergeFiles,
  parseLog,
  parseNameStatus,
  parseRefs,
  parseStatus,
  parseTags,
} from './parse'
import { EMPTY_DATA, EMPTY_PUSH, EMPTY_VIEW, INITIAL_UI } from './state'

const data = atom({ plugin: 'git-panel', key: 'data' } as const, EMPTY_DATA, { shape: 'data-1' })
const ui = atom({ plugin: 'git-panel', key: 'ui' } as const, INITIAL_UI, { shape: 'ui-1' })
const push = atom({ plugin: 'git-panel', key: 'push' } as const, EMPTY_PUSH, { shape: 'push-1' })

type $ = EngineInterface

let cwd = ''
export const setCwd = (dir: string) => {
  cwd = dir
}

export type Ran = { ok: boolean; out: string; err: string }

export async function git($: $, args: string[], timeoutMs = 30000): Promise<Ran> {
  try {
    const r = await $.process.run(['git', ...args], {
      cwd: cwd || undefined,
      timeoutMs,
      env: { GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0' },
    })

    return { ok: r.exitCode === 0, out: r.stdout, err: r.stderr.trim() }
  } catch (error) {
    return { ok: false, out: '', err: String(error) }
  }
}

function say($: $, message: string) {
  return update($, ui, u => ({ ...u, message, busy: "" }))
}

/** Reloads everything the panel shows. */
export async function refresh($: $): Promise<void> {
  const u = await read($, ui)
  const root = await git($, ['rev-parse', '--show-toplevel'])
  if (!root.ok) {
    await update($, data, d => ({ ...d, error: 'Not a git repository: ' + (cwd || '.') }))
    return
  }

  const [head, upstream, log, refs, tags, status, originHead] = await Promise.all([
    git($, ['rev-parse', '--abbrev-ref', 'HEAD']),
    git($, ['rev-parse', '--abbrev-ref', '@{u}']),
    git($, ['log', `--format=${LOG_FORMAT}`, '-n', String(u.logLimit), ...(u.isAllBranches ? ['--all'] : [])]),
    git($, ['for-each-ref', `--format=${REF_FORMAT}`, 'refs/heads', 'refs/remotes']),
    git($, ['for-each-ref', '--sort=-creatordate', `--format=${TAG_FORMAT}`, 'refs/tags']),
    git($, ['status', '--porcelain=v1', '-z']),
    git($, ['symbolic-ref', '--short', 'refs/remotes/origin/HEAD']),
  ])

  const branches = parseRefs(refs.out)
  const base = originHead.ok
    ? originHead.out.trim().replace(/^origin\//, '')
    : branches.some(b => b.name === 'main')
      ? 'main'
      : 'master'
  const merged = await git($, ['branch', '--merged', base, '--format=%(refname:short)'])
  let ahead = 0
  let behind = 0
  if (upstream.ok) {
    const counts = await git($, ['rev-list', '--left-right', '--count', '@{u}...HEAD'])
    const [b, a] = counts.out.trim().split(/\s+/).map(Number)
    behind = b ?? 0
    ahead = a ?? 0
  }

  await update($, data, () => ({
    root: root.out.trim(),
    branch: head.out.trim(),
    upstream: upstream.ok ? upstream.out.trim() : '',
    ahead,
    behind,
    base,
    commits: parseLog(log.out),
    branches,
    merged: merged.out.split('\n').map(s => s.trim()).filter(Boolean),
    tags: parseTags(tags.out),
    ...parseStatus(status.out),
    error: log.ok ? '' : log.err,
  }))
}

/** Runs a git command that changes something, then refreshes and reports. */
export async function act($: $, label: string, args: string[], timeoutMs = 30000): Promise<boolean> {
  await update($, ui, u => ({ ...u, busy: label + '…', confirm: '', message: '' }))
  const r = await git($, args, timeoutMs)
  await refresh($)
  const detail = (r.ok ? r.out || r.err : r.err || r.out).trim().split('\n').slice(-3).join(' | ')
  await say($, `${r.ok ? '✓' : '✗'} ${label}${detail ? ': ' + detail : ''}`)

  return r.ok
}

// ---- diffs of a commit selection -------------------------------------------

const SHOW = ['show', '--format=', '-M', '--diff-merges=first-parent']

/** Files and title for selected commits; the first file's diff opened. */
export async function selectionView($: $, commits: Commit[], selected: string[]): Promise<DiffView> {
  if (selected.length === 0) return EMPTY_VIEW
  const picked = chronological(commits, selected)
  const oldest = picked[0]
  const newest = picked[picked.length - 1]
  if (!oldest || !newest) return EMPTY_VIEW
  const title =
    picked.length === 1
      ? `${newest.short} ${newest.subject}`
      : `${picked.length} commits combined (${oldest.short}…${newest.short})`

  let files: FileChange[] = []
  if (picked.length > 1 && isContiguous(commits, selected)) {
    const r = await git($, ['diff', '--name-status', '-M', `${oldest.hash}^`, newest.hash])
    if (r.ok) files = parseNameStatus(r.out)
  }
  if (files.length === 0) {
    const lists = await Promise.all(picked.map(c => git($, [...SHOW, '--name-status', c.hash])))
    files = mergeFiles(lists.map(r => parseNameStatus(r.out)))
  }
  const file = files[0]?.path ?? ''

  return { title, files, file, diff: file ? await selectionDiff($, commits, selected, file) : '' }
}

/** One file's diff across the selection: one diff for a linear run, else each commit's in order. */
export async function selectionDiff($: $, commits: Commit[], selected: string[], file: string): Promise<string> {
  const picked = chronological(commits, selected)
  const oldest = picked[0]
  const newest = picked[picked.length - 1]
  if (!oldest || !newest) return ''
  if (picked.length > 1 && isContiguous(commits, selected)) {
    const r = await git($, ['diff', '-M', `${oldest.hash}^`, newest.hash, '--', file])
    if (r.ok) return clip(r.out)
  }
  const parts = await Promise.all(picked.map(c => git($, [...SHOW, c.hash, '--', file])))

  return clip(parts.map(r => r.out).join('\n'))
}

/** Updates the panel's selection and its diff view. */
export async function selectCommits($: $, selected: string[]): Promise<void> {
  const d = await read($, data)
  await update($, ui, u => ({ ...u, selected, busy: 'Loading diff…' }))
  const view = await selectionView($, d.commits, selected)
  await update($, ui, u => (sameList(u.selected, selected) ? { ...u, view, busy: '' } : u))
}

export async function openCommitFile($: $, file: string): Promise<void> {
  const [d, u] = [await read($, data), await read($, ui)]
  const diff = await selectionDiff($, d.commits, u.selected, file)
  await update($, ui, x => ({ ...x, view: { ...x.view, file, diff } }))
}

/** Working-tree diff of one file: staged, unstaged or untracked. */
export async function openChange($: $, kind: 'staged' | 'unstaged' | 'untracked', path: string): Promise<void> {
  const args =
    kind === 'staged'
      ? ['diff', '--cached', '-M', '--', path]
      : kind === 'unstaged'
        ? ['diff', '--', path]
        : ['diff', '--no-index', '--', '/dev/null', path]
  const r = await git($, args)
  const title = `${kind}: ${path}`
  await update($, ui, u => ({ ...u, view: { title, files: [], file: path, diff: clip(r.out) } }))
}

const sameList = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i])

// ---- push preview ------------------------------------------------------------

export async function preparePush($: $): Promise<void> {
  const d = await read($, data)
  const range = d.upstream ? ['@{u}..HEAD'] : ['HEAD', '--not', '--remotes']
  const log = await git($, ['log', `--format=${LOG_FORMAT}`, ...range])
  const commits = parseLog(log.out)
  const target = d.upstream || `origin/${d.branch} (new)`
  const selected = commits.map(c => c.hash)
  await update($, push, () => ({ target, commits, selected, view: EMPTY_VIEW }))
  const view = await selectionView($, commits, selected)
  await update($, push, p => ({ ...p, view }))
}

export async function selectPushCommits($: $, selected: string[]): Promise<void> {
  const p = await read($, push)
  await update($, push, x => ({ ...x, selected }))
  const view = await selectionView($, p.commits, selected)
  await update($, push, x => ({ ...x, view }))
}

export async function openPushFile($: $, file: string): Promise<void> {
  const p = await read($, push)
  const diff = await selectionDiff($, p.commits, p.selected, file)
  await update($, push, x => ({ ...x, view: { ...x.view, file, diff } }))
}

export async function doPush($: $): Promise<boolean> {
  const d = await read($, data)
  const args = d.upstream ? ['push'] : ['push', '-u', 'origin', d.branch]

  return act($, 'Push', args, 300000)
}
