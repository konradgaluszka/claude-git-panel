import { expect, test } from 'claude-code/testing'

import { fileTree, isContiguous, parseLog, parseNameStatus, parseStatus } from '../hooks/parse'

const S = '\x1f'
const log = [
  ['c3', 'c3s', 'c2', 'Ann', '1h ago', 'third', 'HEAD -> main'],
  ['c2', 'c2s', 'c1', 'Ann', '2h ago', 'second', ''],
  ['c1', 'c1s', 'c0', 'Ann', '3h ago', 'first', 'tag: v1'],
].map(r => r.join(S)).join('\n')

test('log lines parse into commits', async () => {
  const commits = parseLog(log)
  expect(commits.length).toBe(3)
  expect(commits[0]?.parents).toEqual(['c2'])
  expect(commits[2]?.refs).toBe('tag: v1')
})

test('adjacent commits are one range, gaps are not', async () => {
  const commits = parseLog(log)
  expect(isContiguous(commits, ['c3', 'c2'])).toBe(true)
  expect(isContiguous(commits, ['c3', 'c1'])).toBe(false)
})

test('porcelain status splits staged, unstaged and untracked', async () => {
  const s = parseStatus('M  a.ts\0 M b.ts\0MM c.ts\0R  new.ts\0old.ts\0?? d.ts\0')
  expect(s.staged.map(f => f.path)).toEqual(['a.ts', 'c.ts', 'new.ts'])
  expect(s.staged[2]?.from).toBe('old.ts')
  expect(s.unstaged.map(f => f.path)).toEqual(['b.ts', 'c.ts'])
  expect(s.untracked).toEqual(['d.ts'])
})

test('name-status keeps rename sources', async () => {
  expect(parseNameStatus('M\ta.ts\nR100\tx.ts\ty.ts\n')).toEqual([
    { status: 'M', path: 'a.ts' },
    { status: 'R', path: 'y.ts', from: 'x.ts' },
  ])
})

test('file tree folds single-child folders', async () => {
  const rows = fileTree([
    { status: 'M', path: 'src/world/a.ts' },
    { status: 'A', path: 'src/world/b.ts' },
    { status: 'M', path: 'README.md' },
  ])
  expect(rows.map(r => `${r.depth}:${r.label}`)).toEqual(['0:src/world/', '1:a.ts', '1:b.ts', '0:README.md'])
})
