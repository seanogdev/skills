---
name: stidy
description: Delete merged local git branches and remove their worktrees, switching off a merged current branch. The current branch also goes once the remote has all of its commits, merged or not. Scope is the current branch or worktree by default, this repo with --repo, or every repo under the home folder (or each --root) with --all. Local only. It never changes the remote.
license: MIT
argument-hint: '[--branch <name> | --repo | --all [--root <dir>]] [--apply] [--base <ref>] [--force-dirty] [--no-gh]'
disable-model-invocation: true
allowed-tools: Bash(node *stidy/scripts/prune.ts*), Bash(git worktree list*), Bash(git branch*), Bash(git log*), Bash(gh pr view*)
---

# Prune merged and pushed branches

This skill deletes local branches and removes their worktrees. It changes nothing on the remote: it
never pushes, deletes a remote branch or closes a pull request. Its access to GitHub is read-only, to
learn each branch's PR base and merge status.

## Scope

- No scope argument: the branch checked out where the session runs, or the one `--branch <name>` names. It goes when it's merged or when the remote has all of its commits. In a linked worktree, the run removes that worktree and its branch. In the main checkout, it switches to the default branch and then deletes the branch. The default branch itself has nothing to clean.
- `--repo`: every local branch of this repository. Only merged branches go.
- `--all`: every repository under each `--root` (default: the home folder), each cleaned as `--repo`. The search skips hidden folders and any named `node_modules` or `Library`. `--base` applies to one repository, so it can't be combined with `--all`.

Arguments from the user: `$ARGUMENTS`

## Steps

1. **Leave a worktree the run removes.** With no scope argument, in a linked worktree, the run
   removes the worktree this session works in, unless `--branch` names a different branch. A shell
   whose directory is removed fails every later command, so leave the worktree before such a run.
   When your harness has an `ExitWorktree` tool and this session entered the worktree with its
   `EnterWorktree` tool, call `ExitWorktree` with the action that keeps the worktree, since the
   script removes it. Otherwise `cd` to the main checkout: the first `worktree` line of
   `git worktree list --porcelain`. Either way, add `--branch <branch>` with the worktree's branch
   to the arguments, since the main checkout has a branch of its own.

   `--repo --apply` and `--all --apply` can remove this session's worktree too. When the plan lists
   it, leave it the same way before applying, but without `--branch`.

2. **Run it.**

   ```bash
   node scripts/prune.ts $ARGUMENTS
   ```

   A single branch is cleaned immediately, with no dry-run. `--repo` and `--all` without `--apply`
   print a plan and change nothing. The script queries GitHub once per branch, and removing a worktree
   can take a minute or more because it deletes `node_modules`, so run a `--repo --apply` or `--all`
   command in the background to keep it from timing out.

3. **Report** in a few lines:

   - The worktrees removed, and the branch the main checkout switched to.
   - Every `FAILED` line, and any warning that the fetch failed, since the run then judged the
     branches by old remote refs.
   - The branches deleted, each with the reason: the merged PR and its base branch, the fallback
     base, or the remote branch that has all of its commits.
   - The branches kept, with the ahead-count and the PR state, those skipped for uncommitted
     changes, those whose worktree another program works in, with the program, and those under "Merged on GitHub but local tip differs".
   - For a plan without `--apply`, the same groups as what the run would do, and the command that
     carries it out.

   When the session is on the default branch, so there was nothing to clean, name any worktrees this
   session made and offer to clean each one with `--branch`.

   When step 1 left a worktree that the script kept, say so: the session now works in the main
   checkout.

## What gets removed

A branch goes when one of these is true:

- GitHub reports its PR as `MERGED` into that PR's own base branch. Squash merges, rebase merges and
  merges into another feature branch in a stack all count.
- Its tip is an ancestor of the fallback base, `origin/<default>`. This covers merge commits and
  fast-forward merges, and needs no network.
- In the default scope only: its tip is an ancestor of `origin/<branch>`, or of its upstream on
  a remote. The
  remote still has all of its work, so this applies even when its PR is open. `--repo` and `--all`
  keep such a branch, because they would also remove the worktrees of other work in progress.

## Gotchas

- When GitHub reports a branch's PR as merged but the local tip differs from the commit it merged, the
  script never deletes the branch, since the difference can mean commits that were never pushed. It
  lists the branch under "Merged on GitHub but local tip differs", for the user to delete by hand.
- GitHub detection needs an authenticated `gh`. Without one, or with `--no-gh`, only the git checks
  run, so a squash-merged branch can stay. Flag any branch that looks merged by PR, so the user can
  delete it by hand. When a lookup fails for some branches, the script warns and lists them; relay
  that, since their merge status on GitHub went unchecked.
- The script skips a branch whose worktree, or the main checkout when the branch is checked out
  there, has uncommitted changes. `--force-dirty` includes it, and removing a
  worktree discards its uncommitted changes.
- The script keeps a worktree that another program in a terminal works in, such as an agent session or
  a dev server, and `--force-dirty` doesn't change that. Stop such a program only when this session
  started it. Otherwise leave it, and the worktree, to the user. An open editor or an idle shell doesn't
  count.
