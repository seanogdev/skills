---
name: sconflict
description: Resolve the merge conflicts on a branch, have a resolution that took judgement reviewed, and push. Use when the user says "resolve the conflicts", "fix the merge conflicts", "this PR has conflicts", "update my branch with main", "rebase onto main and sort out the conflicts", or a merge, rebase or cherry-pick stops on a conflict. Not for addressing review comments, merging a PR into its base, or a first review of a branch.
license: MIT
argument-hint: '[PR number, url or branch] [base branch]'
---

Bring a branch up to date with its base, resolving every conflict so both sides keep what they meant to do. Then push, after a review when the resolution took judgement.

Pass `scripts/state.ts` only the PR or branch and the base that `$ARGUMENTS` name, with a PR as a plain number or URL: the shell drops everything after a `#`. The rest of the arguments, such as a request to rebase, is for you.

## 1. Find the conflict

Run `git fetch`, then:

```bash
node scripts/state.ts [<PR or branch>] [<base>] --history
```

It prints JSON:

- `branch`, and `checkout`: the worktree that has it checked out, or `null`. Work in `checkout`. When it is `null`, check the branch out first, in a new worktree if the current checkout is in use, and run the script again from there.
- `base`, and `baseFrom`: whether it came from the `argument`, the `pr` or the remote `default`.
- `operation`: a `merge`, `rebase` or `cherry-pick` already in progress, or `null`. If one is in progress, continue it rather than starting a different one.
- `dirty`: uncommitted changes to tracked files. If they aren't yours to commit, stop and ask.
- `head`: the branch head; partway through a rebase, the head from before it began. It must contain every commit on `origin/<branch>`, or a force push drops the missing ones: a local branch can be behind, and a new worktree can start from the base. Check that, then record it as the old head before the update.
- `history.suggested`, which only `--history` reads: `merge`, unless the branch is kept linear, with no merge commits and with force pushes on its PR.

With nothing in progress, start the update:

- **Merge** by default: `git merge origin/<base>`.
- **Rebase** only when the user asked for it, or `history.suggested` is `rebase`.

If the update finishes with no conflicts, pick up step 2 at the search for semantic conflicts: a clean textual merge can still break the code.

## 2. Resolve

Run `state.ts` again. `conflicts` lists every conflicted file. The step is done when `done` is `true`: no conflicted file left, and no conflict marker in a tracked file (`markers`).

It names the two sides `branch` and `other` (the base, or the picked commit), with `sides` giving the ref for each, and has already swapped git's "ours" and "theirs", which a rebase reverses. Each file has its `kind` (`both-modified`, `deleted-on-branch`, `added-on-other` and so on), `branchCommits` and `otherCommits`: the commits that touched it on each side since `mergeBase`, and `generated` for a lockfile or a generated file.

Learn what each side meant from those commits, `git diff <mergeBase> <side ref> -- <file>` and the code that calls into the hunk, then keep both intents:

- **Lockfiles and generated files.** Take the base version, then run the tool that generates them. Never merge their text by hand.
- **A file one side moved or deleted.** Carry the other side's change to where the code went. If it was removed on purpose, drop the change and say so.
- **An unclear hunk, or two sides that want things that can't both hold.** Resolve the rest and ask the user, with each side's reason. A guessed resolution looks finished and hides a bug.

Then look for **semantic conflicts**: code that merged cleanly but no longer fits together. One side renames, moves or removes something, or changes its signature, type, unit or meaning, while the other adds a new use of the old form. Or both sides take the same number or key, such as a migration's. Search the merged tree for every use of what either side changed that way.

Run the project's checks and fix any failure the update caused. One that the base or the old head already has isn't yours: run the check there to confirm it, then leave it and report it.

Finish the operation with the default message. A rebase stops again at each commit that conflicts, so repeat this step until `operation` is `null`. With nothing in progress, commit any fix on top, because the review reads only commits.

## 3. Review

Run `node scripts/state.ts <branch> <base> --since <old head>`. Its `review` gives the update (`merge`, `rebase` or `none`), the `commands` that show the resolution, and the `push` command.

A **plain** resolution goes straight to step 4: each hunk is a few lines with one obvious answer, such as two entries added to one list or a regenerated lockfile, nothing from either side was dropped, and the search for semantic conflicts found nothing. Anything else gets a review.

Have a subagent with a fresh context review the resolution. Without subagents, do it yourself as a separate pass. Give the reviewer:

- `references/review.md`, by its absolute path, as its instructions.
- The checkout, the base, the old head, the new head, and the `commands`.
- As settled points, to raise again only with new evidence: each choice the user made, and each finding declined in an earlier round, with its evidence.

Leave out how you resolved anything, what you checked and what you believe is right. It would lead the reviewer.

When there are findings, run `sfix` on them as findings already in the session, and tell it to restore a lost change from the side that made it, to commit on top rather than amend the merge, and to leave the pull request description alone. If it isn't installed, give the user the findings and stop. Run the checks again, and have the new commits reviewed too unless each fix is plain too. Stop when a review leaves nothing to act on.

## 4. Push

Push once every finding is settled and the update causes no failing check. A failure the base or the old head already had does not hold the push. When your caller pushes the branch itself, skip this step.

Run the `push` command. Never use a plain `--force`. If the push is rejected because someone pushed to the branch during the pass, fetch, look at what they pushed, and bring it in before you push again.

If the branch has an open PR, run `node scripts/state.ts <branch> --wait-mergeable` and read `pr.mergeable`; it waits out an `UNKNOWN`, or a `CONFLICTING` left over from before the push, itself. A non-null `prError` means `gh` failed, not that there is no PR: fix the cause, such as an expired sign-in, and run it again. `MERGEABLE` means you are done. `CONFLICTING` means the base moved during the pass: go back to step 1. If it is still `UNKNOWN`, run it again.

## 5. Report

Write it after the push, so the shas in it are real. Lead with a table, one row per conflicted file:

| File                | Resolution                                                               |
| ------------------- | ------------------------------------------------------------------------ |
| `src/api/user.ts`   | Kept the base's new `fetchUser` signature and the branch's retry wrapper |
| `package-lock.json` | Regenerated from the base version                                        |
| `src/old/legacy.ts` | Deleted, as on the base. The branch's edit moved to `src/new/legacy.ts`  |

When there was a review, add `sfix`'s table of its findings, or "No findings". Below that, add only what applies:

- Whether the update was a merge or a rebase, and the push command you ran.
- Every hunk where you took one side whole, and why.
- Every check that still fails, and whether the base or the old head has the same failure.
- Anything that needs the user's call.
