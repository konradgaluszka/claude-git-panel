# git-panel

An IntelliJ-style Git tool window for Claude Code. It shows the repository of the session's working folder.

## What it does

- **`/git`** opens the Git panel beside the chat.
- **Log**: click a commit to see its changed files as a tree and the diff of each file. Turn on multi-select to
  combine several commits into one diff.
- **Changes**: staged, unstaged and untracked files with their diffs; stage and unstage per file or all at once.
- **Branches**: create, switch, rename and delete branches (delete asks to confirm; unmerged ones need a force
  confirm). Old branches are hidden by default, with separate toggles for "no commit in 30 days" and "merged".
- **Tags**: create a tag at the selected commit or HEAD (`v1.2 notes` makes an annotated tag), push, delete.
- **Fetch, Pull (fast-forward only), Push…**: push opens a preview of the commits to send, with their file tree
  and diffs, before anything is pushed.
- A row above the prompt shows the branch, ahead/behind counts and changes, with Git, Fetch, Pull and Push buttons.

Pane hotkeys: `f` fetch, `l` pull, `u` push, `r` refresh, `1`–`4` tabs.

Git runs without prompts, so pushing and pulling need credentials from an SSH key or a credential helper.

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install git-panel --marketplace konradgaluszka/claude-git-panel
```

Answer `y` to add the marketplace, then pick a scope with Enter.

From a shell:

```bash
claude plugin install git-panel --marketplace konradgaluszka/claude-git-panel
```

In the desktop app, where `/plugin` does not run: click + next to the prompt box, then Plugins, Add marketplace
with `konradgaluszka/claude-git-panel`, then Add plugin.
