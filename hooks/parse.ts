// Pure parsing and shaping of git output. No engine calls here.
import type { Branch, Commit, FileChange, Tag } from '../types'

export const SEP = '\x1f'
export const STALE_DAYS = 30

export const LOG_FORMAT = ['%H', '%h', '%P', '%an', '%ar', '%s', '%D'].join('%x1f')

export const REF_FORMAT = [
  '%(refname)',
  '%(refname:short)',
  '%(committerdate:unix)',
  '%(committerdate:relative)',
  '%(upstream:short)',
  '%(upstream:track)',
].join('%1f')

export const TAG_FORMAT = [
  '%(refname:short)',
  '%(creatordate:relative)',
  '%(objectname:short)',
  '%(subject)',
].join('%1f')

const lines = (text: string) => text.split('\n').filter(line => line.length > 0)

export function parseLog(text: string): Commit[] {
  return lines(text).map(line => {
    const [hash, short, parents, author, age, subject, refs] = line.split(SEP)

    return {
      hash: hash ?? '',
      short: short ?? '',
      parents: (parents ?? '').split(' ').filter(Boolean),
      author: author ?? '',
      age: age ?? '',
      subject: subject ?? '',
      refs: refs ?? '',
    }
  })
}

export function parseRefs(text: string): Branch[] {
  return lines(text)
    .map(line => {
      const [ref, name, time, age, upstream, track] = line.split(SEP)

      return {
        ref: ref ?? '',
        name: name ?? '',
        isRemote: (ref ?? '').startsWith('refs/remotes/'),
        time: Number(time ?? 0),
        age: age ?? '',
        upstream: upstream ?? '',
        track: track ?? '',
      }
    })
    .filter(branch => !branch.ref.endsWith('/HEAD'))
}

export function parseTags(text: string): Tag[] {
  return lines(text).map(line => {
    const [name, age, short, subject] = line.split(SEP)

    return { name: name ?? '', age: age ?? '', short: short ?? '', subject: subject ?? '' }
  })
}

/** `git diff --name-status -M` output. */
export function parseNameStatus(text: string): FileChange[] {
  return lines(text).map(line => {
    const [status, a, b] = line.split('\t')
    const code = (status ?? '').charAt(0)

    return b === undefined
      ? { status: code, path: a ?? '' }
      : { status: code, path: b, from: a ?? '' }
  })
}

export type Status = { staged: FileChange[]; unstaged: FileChange[]; untracked: string[] }

/** `git status --porcelain=v1 -z` output. */
export function parseStatus(text: string): Status {
  const parts = text.split('\0')
  const out: Status = { staged: [], unstaged: [], untracked: [] }

  for (let i = 0; i < parts.length; i += 1) {
    const entry = parts[i] ?? ''
    if (entry.length < 4) continue
    const x = entry.charAt(0)
    const y = entry.charAt(1)
    const path = entry.slice(3)
    let from: string | undefined

    if (x === 'R' || x === 'C') {
      from = parts[i + 1]
      i += 1
    }
    if (x === '?' && y === '?') {
      out.untracked.push(path)
      continue
    }
    if (x !== ' ' && x !== '!') out.staged.push(from ? { status: x, path, from } : { status: x, path })
    if (y !== ' ' && y !== '!') out.unstaged.push({ status: y, path })
  }

  return out
}

/**
 * True when the selected commits form one linear run in the log: each one's
 * first parent is the next older selected commit. Then one `git diff` covers
 * them all.
 */
export function isContiguous(commits: Commit[], selected: string[]): boolean {
  const picked = commits.filter(c => selected.includes(c.hash))
  if (picked.length !== selected.length) return false

  return picked.every((c, i) => {
    const older = picked[i + 1]

    return older === undefined || (c.parents.length === 1 && c.parents[0] === older.hash)
  })
}

/** Selected commits, oldest first, in log order. */
export function chronological(commits: Commit[], selected: string[]): Commit[] {
  return commits.filter(c => selected.includes(c.hash)).reverse()
}

export function isStale(branch: Branch, nowSeconds: number): boolean {
  return nowSeconds - branch.time > STALE_DAYS * 24 * 3600
}

export type TreeRow = { depth: number; label: string; path?: string; status?: string }

/**
 * Files as an indented directory tree, single-child folders folded
 * (`src/world/` rather than `src/` then `world/`).
 */
export function fileTree(files: FileChange[]): TreeRow[] {
  type Node = { dirs: Map<string, Node>; files: FileChange[] }
  const root: Node = { dirs: new Map(), files: [] }

  for (const file of files) {
    const parts = file.path.split('/')
    parts.pop()
    let node = root
    for (const part of parts) {
      let next = node.dirs.get(part)
      if (!next) {
        next = { dirs: new Map(), files: [] }
        node.dirs.set(part, next)
      }
      node = next
    }
    node.files.push(file)
  }

  const rows: TreeRow[] = []
  const walk = (node: Node, depth: number) => {
    for (const [name, child] of [...node.dirs].sort(([a], [b]) => a.localeCompare(b))) {
      let label = name
      let folded = child
      while (folded.files.length === 0 && folded.dirs.size === 1) {
        const [nextName, nextNode] = [...folded.dirs][0] as [string, Node]
        label += "/" + nextName
        folded = nextNode
      }
      rows.push({ depth, label: label + '/' })
      walk(folded, depth + 1)
    }
    for (const file of [...node.files].sort((a, b) => a.path.localeCompare(b.path))) {
      rows.push({ depth, label: file.path.split('/').pop() ?? file.path, path: file.path, status: file.status })
    }
  }
  walk(root, 0)

  return rows
}

/** Union of several commits' file lists, latest status per path. */
export function mergeFiles(lists: FileChange[][]): FileChange[] {
  const byPath = new Map<string, FileChange>()
  for (const list of lists) for (const file of list) byPath.set(file.path, file)

  return [...byPath.values()]
}

export const MAX_DIFF = 90000

export function clip(diff: string): string {
  if (diff.length <= MAX_DIFF) return diff
  const cut = diff.lastIndexOf('\n@@', MAX_DIFF)

  return diff.slice(0, cut > 0 ? cut : MAX_DIFF)
}
