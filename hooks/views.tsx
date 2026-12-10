// Drawing helpers for the git panes. Each takes the surface's element table.
import type { ElementTable } from 'claude-code'

import type { Commit, DiffView, FileChange } from '../types'
import { fileTree } from './parse'

export type El = ElementTable

const STATUS_COLOR: Record<string, string> = {
  A: 'green',
  M: 'blue',
  D: 'red',
  R: 'magenta',
  C: 'magenta',
  '?': 'yellow',
}

export const statusColor = (status: string) => STATUS_COLOR[status] ?? 'gray'

/** Short labels for the ref decorations git prints with %D. */
export function refChips(refs: string): string[] {
  return refs
    .split(', ')
    .filter(Boolean)
    .map(ref => ref.replace(/^HEAD -> /, '⎇ ').replace(/^tag: /, '🏷 '))
}

export function commitRow(
  el: El,
  prefix: string,
  commit: Commit,
  isSelected: boolean,
  onPress: () => unknown,
) {
  const { Button, Text } = el

  return (
    <Button key={`${prefix}${commit.hash}`} plain onPress={onPress}>
      {isSelected ? '● ' : '○ '}
      <Text color="yellow">{commit.short}</Text>{' '}
      {refChips(commit.refs).map(chip => (
        <Text color="cyan">[{chip}] </Text>
      ))}
      {commit.subject} <Text dimColor>— {commit.author}, {commit.age}</Text>
    </Button>
  )
}

/** A selection's file tree and the open file's diff. */
export function diffView(el: El, prefix: string, view: DiffView, onFile: (path: string) => unknown) {
  const { Box, Button, Text, Code } = el
  if (!view.title && !view.diff) return <Text dimColor>Select a commit or a file to see its diff.</Text>

  return (
    <Box flexDirection="column" marginTop={1}>
      <Text bold>{view.title}</Text>
      {view.files.length > 0 && (
        <Box flexDirection="column" marginY={1}>
          <Text dimColor>{view.files.length} changed files</Text>
          {fileTree(view.files).map(row =>
            row.path === undefined ? (
              <Text dimColor>
                {'  '.repeat(row.depth)}▾ {row.label}
              </Text>
            ) : (
              <Button key={`${prefix}${row.path}`} plain onPress={() => onFile(row.path ?? '')}>
                {'  '.repeat(row.depth)}
                <Text color={statusColor(row.status ?? '')}>{row.status} </Text>
                {row.path === view.file ? <Text bold>▸ {row.label}</Text> : row.label}
              </Button>
            ),
          )}
        </Box>
      )}
      {view.file && <Text color="cyan">{view.file}</Text>}
      {view.diff ? (
        <Code source={view.diff} path={view.file} format="diff" wrap="truncate-end" />
      ) : (
        view.file && <Text dimColor>No textual diff (binary, mode change or rename only).</Text>
      )}
    </Box>
  )
}

export function fileRow(
  el: El,
  key: string,
  file: FileChange,
  isOpen: boolean,
  onOpen: () => unknown,
  action: { label: string; onPress: () => unknown },
) {
  const { Box, Button, Text } = el

  return (
    <Box flexDirection="row" gap={1}>
      <Button key={`${key}:${action.label}`} label={action.label} dimColor onPress={action.onPress} />
      <Button key={key} plain onPress={onOpen}>
        <Text color={statusColor(file.status)}>{file.status} </Text>
        {isOpen ? <Text bold>{file.path}</Text> : file.path}
        {file.from ? <Text dimColor> ← {file.from}</Text> : ''}
      </Button>
    </Box>
  )
}
