---
name: sconflict
description: Resolve the merge conflicts on a branch, have the resolution reviewed, fix what the review finds, and push. Use when the user says "resolve the conflicts", "fix the merge conflicts", "this PR has conflicts", "update my branch with main", "rebase onto main and sort out the conflicts", or a merge, rebase or cherry-pick stops on a conflict. Not for addressing review comments, merging a PR into its base, or a first review of a branch.
license: MIT
argument-hint: '[PR number, url or branch] [base branch]'
---

Bring a branch up to date with its base, resolving every conflict so both sides keep what they meant to do. Then get a fresh review of the resolution, take each finding to a conclusion, and push.

`$ARGUMENTS` holds what the user typed after the skill name, and is empty if they typed nothing.

`scripts/state.ts` is in the same directory as this file. Expand it to a full path before you run it. Pass it only the PR or branch and the base that `$ARGUMENTS` name, with a PR as a plain number or URL: the shell drops everything after a `#`. The rest of the arguments, such as a request to rebase, is for you.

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
- `head`: the branch head; partway through a rebase, the head from before it began. Record it before the update, because the review needs it. It must contain every commit on `origin/<branch>`. A new worktree can start from the base instead, and a local branch can be behind, so check before you update.
- `history.suggested`, which only `--history` reads: `merge`, unless the branch is kept linear, with no merge commits and with force pushes on its PR.

With nothing in progress, start the update:

- **Merge** by default: `git merge origin/<base>`. A merge adds a commit and rewrites nothing, so the push needs no force.
- **Rebase** only when the user asked for it, or `history.suggested` is `rebase`. A rebase rewrites published commits, so the push needs `--force-with-lease`.

If the update finishes with no conflicts, there is nothing to resolve, but a clean textual merge can still break the code. Pick up step 2 at the search for semantic conflicts, and carry on from there.

## 2. Resolve each conflict

Run `state.ts` again. `conflicts` lists every conflicted file, and every one gets a resolution. Done means `done` is `true`: no conflicted file left, and no conflict marker in a tracked file (`markers`).

`state.ts` names the two sides `branch` and `other` (the base, or the picked commit), with `sides` giving the ref for each. It has already swapped git's "ours" and "theirs", which a rebase reverses. Each file has its `kind` (`both-modified`, `deleted-on-branch`, `added-on-other` and so on), `branchCommits` and `otherCommits`: the commits that touched it on each side since `mergeBase`, and `generated` for a lockfile or a generated file.

For each conflicted hunk, learn the intent of both sides before you write anything:

- Read the commits in `branchCommits` and `otherCommits`.
- Read `git diff <mergeBase> <side ref> -- <file>` for each side. Comparing with the base version shows what each side changed, which the two conflict halves alone don't.
- Read the whole file and the code that calls into the hunk, not just the markers.

Write a resolution that keeps both intents. Taking one side whole is correct only when the other side's change is already present in another form, or the other side deleted the code on purpose. Say which in the summary.

Some files have their own rules:

- **Lockfiles and generated files** (`generated`). Take the base version, then run the tool that generates them. Never merge their text by hand.
- **A file deleted on one side and changed on the other.** Find out why it was deleted. If the code moved, carry the change to where it moved. If it was removed on purpose, drop the change and say so.
- **A rename on one side.** Apply the other side's edits to the renamed file, and update any new caller that still uses the old name.

When the intent of a hunk is unclear, ask the user. A guessed resolution looks finished and hides a bug.

Look past the conflict list for **semantic conflicts**: code that merged cleanly but no longer fits together. One side renames a function, changes a signature or a type, or removes an export, while the other adds a new use of the old form. Search the merged tree for every name either side renamed or removed.

Run the project's checks: build, type check, lint and tests, whatever the repo defines. Fix any failure the update caused. A failure the base branch also has isn't yours, but confirm it on the base before you say so.

If the operation is still in progress, finish it: stage the files and run `git merge --continue`, `git rebase --continue` or `git cherry-pick --continue`. Keep the default merge message. A rebase stops again at each commit that conflicts, so repeat this step for each stop until `operation` is `null`. If nothing is in progress, commit any fix you made as a commit on top, because the review reads only commits.

Then run `node scripts/state.ts <branch> <base> --since <old head>`. Its `review` gives the update (`merge`, `rebase` or `none`), the `commands` that show the resolution, and the `push` command.

## 3. Review the resolution

Get a review from a reviewer who did not write the resolution. Dispatch a subagent with a fresh context if your harness has them. Otherwise, reread the brief below and run the review yourself as a separate pass.

Give the reviewer the base, the old branch head from step 1, the new head, the `review.commands` from `state.ts`, and the brief below. The reviewer reads the code and reports, but changes nothing.

> Review how a branch update resolved its merge conflicts. Report findings only, and don't change any files.
>
> Read the resolution with the commands you were given:
>
> - After a merge, `git show --remerge-diff` shows how the resolution differs from git's own conflicted result. Every line in it is a decision a person made. `git log -p` shows the fixup commits after it.
> - After a rebase, `git range-diff` shows how each replayed commit changed.
> - After anything else, such as a cherry-pick, `git log -p` shows each new commit.
>
> Check each of these:
>
> 1. **Lost change.** A change from either side that the result no longer contains. Compare each side's diff from the merge base with the result.
> 2. **Wrong side.** A hunk that kept one side's version where the other side's change was the later or more correct one.
> 3. **Double change.** Code that both sides added in different forms, now present twice.
> 4. **Semantic conflict.** A call, import or type use that refers to something the other side renamed, moved, removed or changed.
> 5. **Stray text.** A conflict marker, a debug line, or an unrelated edit made during the resolution.
> 6. **Tests.** A test that one side added or changed and the result drops, skips or weakens.
>
> For each finding give the file and line, what is wrong, the evidence, and the fix you suggest. Read the code at that line before you report it. Report "no findings" if there are none.

The review is done when it returns findings or an explicit "no findings".

## 4. Address the findings

Take every finding to a conclusion: fix it, or decline it with evidence.

Check each claim against the code as it now stands. Read the surrounding file and trace the path the finding describes. If the claim holds up, fix it. If it misreads the code or can't be reproduced, decline it and name the line that shows why.

Fix the cause, and restore a lost change from the side that made it. Commit each fix as its own small commit on top rather than amending the merge commit, so the PR's reviewer can see what changed after the update.

After the fixes, run the project's checks again. If the fixes touched more than a line or two, send the new commits through step 3 once more. Stop when a review comes back with nothing left to act on.

## 5. Push

Push only once the checks pass and every finding is settled.

Run the `review.push` command. Never use a plain `--force`. If the lease fails, someone pushed to the branch during the pass: fetch, look at what they pushed, and bring it in before you push again.

Read the push result. A rejected push is not a finished pass.

If the branch has an open PR, run `node scripts/state.ts <branch> --wait-mergeable` and read `pr.mergeable`; it waits out an `UNKNOWN`, or a `CONFLICTING` left over from before the push, itself. A non-null `prError` means `gh` failed, not that there is no PR: fix the cause, such as an expired sign-in, and run it again. `MERGEABLE` means you are done. `CONFLICTING` means the base moved during the pass: go back to step 1. If it is still `UNKNOWN`, run it again.

## 6. Report

The summary goes to the user. Write it after the push, so the shas in it are real.

Lead with a table of the conflicts, one row per conflicted file:

| File                | Resolution                                                               |
| ------------------- | ------------------------------------------------------------------------ |
| `src/api/user.ts`   | Kept the base's new `fetchUser` signature and the branch's retry wrapper |
| `package-lock.json` | Regenerated from the base version                                        |
| `src/old/legacy.ts` | Deleted, as on the base. The branch's edit moved to `src/new/legacy.ts`  |

Then a second table of the review findings, one row per finding:

| Finding              | Outcome  | Change                                                |
| -------------------- | -------- | ----------------------------------------------------- |
| `src/api/user.ts:42` | Fixed    | Restored the timeout the branch added (`a1b2c3d`)     |
| `src/app.ts:10`      | Declined | The base re-exports `getUser` on line 3 of `index.ts` |

Every outcome is Fixed or Declined. Name the sha for every fix. If the review found nothing, write "No findings" instead of the table.

Under the tables, add only what they can't hold:

- Whether the update was a merge or a rebase, and the push command you ran.
- Every hunk where you took one side whole, and why.
- Every check that fails on the base too, and so still fails.
- Anything that needs the user's call.
