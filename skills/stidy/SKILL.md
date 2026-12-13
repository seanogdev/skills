---
name: stidy
description: Delete merged local git branches and remove their worktrees, switching off a merged current branch. The current branch also goes once the remote has all of its commits, merged or not. Scope is the current branch or worktree by default, this repo with --repo, or every repo under the home folder (or each --root) with --all. Local only. It never changes the remote.
license: MIT
argument-hint: '[--branch <name> | --repo | --all [--root <dir>]] [--apply] [--base <ref>] [--force-dirty] [--no-gh]'
disable-model-invocation: true
allowed-tools: Bash(node *stidy/scripts/prune.ts*), Bash(git worktree list*), Bash(git branch*), Bash(git log*), Bash(gh pr view*)
---

# Prune merged and pushed branches

Each path in this skill is relative to the directory that holds this file. Expand it to a full path
before you run a command.

This skill deletes local branches and removes their worktrees. It changes nothing on the remote: it
never pushes, deletes a remote branch or closes a pull request. It reads GitHub
read-only, to learn each branch's PR base and merge status.

## Scope

- No scope argument: the branch checked out where the session runs, or the one `--branch <name>` names. It goes when it is merged or when the remote has each of its commits. In a linked worktree, that worktree and its branch. In the main checkout, the branch, with a switch to the default branch before it is deleted. The default branch itself has nothing to clean.
- `--repo`: every local branch of this repository. Only merged branches go.
- `--all`: every repository under each `--root` (default: the home folder), each cleaned as `--repo`. Folders named `node_modules` or `Library`, and hidden folders, are not searched. `--base` names one repository, so it does not combine with `--all`.

Arguments from the user: `$ARGUMENTS`

## Steps

1. **Leave a worktree the run removes.** With no scope argument, in a linked worktree, the run
   removes the worktree this session works in, and a shell whose directory is removed fails every
   later command. When your harness has an `ExitWorktree` tool and this session entered the
   worktree with its `EnterWorktree` tool, call `ExitWorktree` with the action that keeps the
   worktree, since the script removes it. Otherwise `cd` to the main checkout: the first
   `worktree` line of `git worktree list --porcelain`. Either way, add `--branch <branch>` with the
   worktree's branch to the arguments, since the main checkout has a branch of its own.

2. **Run it.**

   ```bash
   node scripts/prune.ts $ARGUMENTS
   ```

   One branch is cleaned at once. `--repo` and `--all` without `--apply` print a plan and change
   nothing. The script queries GitHub once per branch, and worktree removal deletes
   `node_modules`, a minute or more for each worktree: run a `--repo --apply` or `--all` command in
   the background, so it does not time out.

3. **Report** in a few lines:

   - The worktrees removed, and the branch the main checkout switched to.
   - The branches deleted, each with the reason: the merged PR and its base branch, the fallback
     base, or the remote branch that has all of its commits.
   - The branches kept, with the ahead-count and the PR state, and those skipped for uncommitted
     changes.
   - For a plan without `--apply`, the same groups as what the run would do, and the command that
     carries it out.

   When step 1 left a worktree that the script kept, say so: the session now works in the main
   checkout.

## What gets removed

A branch goes when one of these is true:

- GitHub reports its PR as `MERGED` into that PR's own base branch. A branch merged into another
  feature branch in a stack counts. A squash merge counts. A rebase merge counts.
- Its tip is an ancestor of the fallback base, `origin/<default>`. This covers a merge commit and a
  fast-forward merge. It needs no network.
- In the default scope only: its tip is an ancestor of `origin/<branch>`, or of its upstream. The
  remote then keeps all of its work, also for an open PR. `--repo` and `--all` keep such a branch,
  because they would also remove the worktrees of other work in progress.

## Gotchas

- The script never deletes a branch when the local tip differs from the commit GitHub merged. A
  difference means there are unpushed commits after the merge. The script lists that branch under
  "merged on GitHub but local tip differs". The user deletes it by hand.
- GitHub detection needs an authenticated `gh`. Without one, or with `--no-gh`, only the
  git-ancestor check runs. A squash-merged branch then stays. Flag any branch that looks merged by
  PR, so the user can delete it by hand. When a lookup fails for some branches, the script warns and
  lists them; relay that, since their merge status on GitHub went unchecked.
- The script skips a branch whose worktree, or the main checkout when the branch is checked out
  there, has uncommitted changes. `--force-dirty` includes it.
