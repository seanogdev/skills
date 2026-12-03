---
name: worktree-cleanup
description: Remove the git worktree this session works in, once nothing in it would be lost, and delete its local branch when that branch is merged. Local only. It never changes the remote.
license: MIT
argument-hint: '[worktree path or branch]'
disable-model-invocation: true
---

# Remove this worktree

Remove one linked git worktree, then delete its local branch if the branch is merged. Nothing on the remote changes: no push, no remote branch deletion, no pull request change. GitHub is read only, to learn the branch's pull request state.

Arguments from the user: `$ARGUMENTS`

## Steps

1. **Find the worktree.** With no argument, it is the worktree that holds the current directory. An argument is a worktree path, or a branch: find the branch's worktree in `git worktree list --porcelain`. Run the commands in this skill from inside that worktree until step 4.

   ```bash
   git rev-parse --show-toplevel
   git rev-parse --absolute-git-dir
   git rev-parse --path-format=absolute --git-common-dir
   git branch --show-current
   ```

   The first gives the worktree path. When the second and third are the same path, this is the main checkout, not a linked worktree: tell the user and stop. An empty branch means a detached `HEAD`.

2. **Check what would be lost.** Run `git fetch --prune` first, so the remote-tracking refs are current. Then:

   ```bash
   git status --porcelain
   git log --oneline HEAD --not --remotes
   ```

   The first lists uncommitted and untracked files. The second lists commits that no remote has. Ignored files, such as `node_modules`, go with the worktree and need no check.

   When either list is not empty, stop. Show the user both lists and say what removal loses: the files always, and the commits too when `HEAD` is detached or the branch is deleted. Go on only when the user says to remove it anyway; that answer is the only case that takes `--force` in step 4.

3. **Leave the worktree.** A shell whose directory is removed fails every later command. When your harness has an `ExitWorktree` tool and this session entered the worktree with its `EnterWorktree` tool, call `ExitWorktree` with the action that keeps the worktree, since step 4 removes it after the checks above. Otherwise `cd` to the main checkout: the first `worktree` line of `git worktree list --porcelain`.

4. **Remove it.** From the main checkout:

   ```bash
   git worktree remove <path>
   git worktree prune
   ```

   A locked worktree fails here: show the lock reason from `git worktree list --porcelain` and ask the user before `git worktree unlock`.

5. **Delete the branch if it is merged.** Skip this step for a detached `HEAD`. Read the pull request:

   ```bash
   gh pr view <branch> --json state,baseRefName,headRefOid
   ```

   The branch is merged when one of these is true:

   - `state` is `MERGED` and `git rev-parse <branch>` equals `headRefOid`. A squash or rebase merge counts. A different tip means commits came after the merge: keep the branch.
   - `git merge-base --is-ancestor <branch> origin/<base>` succeeds, where `<base>` is `baseRefName`, or the default branch when there is no pull request (`git symbolic-ref --short refs/remotes/origin/HEAD`, or `gh repo view --json defaultBranchRef`).

   When it is merged, run `git branch -D <branch>`; `-d` refuses a squash-merged branch. Otherwise keep the branch, with the reason: the pull request state and how many commits it is ahead of `origin/<base>` (`git rev-list --count origin/<base>..<branch>`). Without an authenticated `gh`, only the ancestor check runs, so a squash-merged branch stays: say so.

## Report

Tell the user, in a few lines:

- The worktree path removed, or why it stayed.
- The branch: deleted, with how it counts as merged, or kept, with the reason.
- Anything the user chose to lose in step 2.
