---
name: ship
description: Commit and push the work on this branch, open a GitHub pull request if there is none, review the change, fix what the review finds, then watch the pull request and take every failing check, conflict and review comment to a conclusion until it is merged or closed, for up to 7 days. Never merges.
license: MIT
argument-hint: '[base branch]'
disable-model-invocation: true
---

Take the work on this branch from the working tree to a pull request that a person can merge, and keep it there. Commit, push, open the pull request, review it, fix it, then watch it. The person merges. You never do.

`$ARGUMENTS` holds what the user typed after the skill name. It is empty when they gave nothing.

The scripts are in `scripts/`, in the folder that holds this file. Run each with `node` and its full path. Each prints JSON or one line, and on failure an error on stderr with exit code 1.

The sibling skill `address-pr` takes review findings, comments, conflicts and failing checks to a conclusion. Steps 4 and 5 hand their work to it. Load it with your harness's skill tool. If it is not installed, stop and tell the user.

## 1. Read the context

```bash
node <skill-folder>/scripts/context.ts [$ARGUMENTS]
```

Keep its output. It gives `branch`, `base`, `onBase`, `ahead` (commits on the branch that the base does not have), `pr` (the open pull request, or `null`), `changes` (uncommitted files), `template` (the pull request template, or `null`) and `deadline` (the end of the watch, in epoch seconds).

- `pr.mine` is `false`: ask before you push to someone else's pull request.
- `onBase` is `true` and there is work to ship: make a new branch named for what the change does, following the repository's naming rules for branches.
- `changes` is empty and `ahead` is 0: stop and tell the user that there is nothing to ship.

## 2. Commit

Read `git diff` for the files in `changes`. Commit the work of this change in small commits that each do one thing. Stage each file by its path. Follow the repository's rules for commit messages.

Leave out each file with a `hold` (`secret` or `rules`) unless the user named it or this session made it for this change. Leave out build output, logs and large binaries that the repository does not track today. Ask the user about each file that you leave out.

## 3. Push and open the pull request

When `pr` is `null`, write the title and the body first. When the repository or your harness has a skill whose description says that it writes a pull request body, load it and write the body with it; a repository skill comes before a harness skill. Fill `template` when it has one, and put that skill's content under the template's headings. Write the body for a reader who was not in this session. Say what the change does and why before you say how. Follow the repository's and the user's rules for pull requests. Put the body in a file.

```bash
node <skill-folder>/scripts/publish.ts <base> [--title <title> --body-file <file>]
```

It pushes without force, opens the pull request when the branch has none, and returns `{url, created}` once GitHub shows the pull request at the local `HEAD`.

When `created` is `false`, compare the description with `git diff <base>...HEAD`. Update it with `gh pr edit` where the branch no longer matches it, with the same skill as above.

## 4. Review

Get a review of the change from `<base>` to `HEAD` from a reviewer who did not write it. Use the first of these that exists:

1. A review command, agent or skill that the repository defines for itself, in its project skills or in its `AGENTS.md`, `CLAUDE.md` or contributing guide.
2. A review skill in your harness: one whose description says that it reviews a branch, a pull request, or the changes since a commit. When more than one fits, take the one that covers the most kinds of defect. Pass it `<base>` as the point to review from.
3. The brief below.

Run a skill or the brief in a subagent with a fresh context when your harness has one, unless the skill dispatches its own reviewers. If it has none, read the skill or the brief again and do the review yourself as a separate pass. Whichever you use reports findings and changes no file; when a skill offers to apply its fixes, decline, since the findings go through `address-pr` below.

> Review the change between `<base>` and `HEAD` on this branch: `git diff <base>...HEAD`. Report findings only. Change no file.
>
> Look for real defects: a bug, a regression, a security hole, a broken contract with a caller, a missing test for new behaviour, a rule broken that the repository writes down (`AGENTS.md`, `CLAUDE.md`, contributing and style guides). Read the code at each line before you report it, and trace the path from a real caller.
>
> For each finding give the file and line, what is wrong, the evidence, and the fix you suggest. Report "no findings" if there are none.

The review is done when it returns findings or an explicit "no findings".

Take the findings through `address-pr` as findings already in the session. Then run `publish.ts <base>` again to push the fixes.

## 5. Watch

Repeat this loop until the pull request is merged or closed, or the `deadline` from step 1 passes:

1. Run `address-pr` on the pull request. It handles new comments, conflicts and failing checks, and waits for the checks on the head.
2. Start the watcher in the background, so that the session stays free and you get notified when it exits:

   ```bash
   node <skill-folder>/scripts/watch.ts <pr-url> <deadline>
   ```

   It polls the pull request each minute. It prints one line and exits when something changes:
   - `merged`, `closed` or `deadline`: go to step 6.
   - `changed: ...`: one line for each field that changed, from a new comment or review, a failing check, a new head commit, or a change between conflicting and mergeable. Go back to item 1.
   - `error: ...`: fix the cause if it is local, such as an expired `gh` sign-in, and start the watcher again. If you cannot fix it, go to step 6.

Between passes, tell the user in one line what changed and what you did about it.

While you watch:

- Never merge the pull request, never enable auto-merge, and never close it.
- Push only new commits on top. A conflict gets a merge of the base, never a rebase.
- When a person pushes to the branch, pull their commits (`git pull --ff-only`) before your next change.
- The watcher reads only GitHub, not the checkout. When the user asks to remove the worktree or the checkout, stop the watcher, remove it, and start the watcher again from the directory that the session is in then. When a later pass needs a change, check out the branch again first.

## 6. Report

Tell the user:

- The pull request link, and its state: merged, closed, or open at the deadline.
- What the review found and what happened to each finding, in the table that `address-pr` gives.
- Each watch pass: what changed and what you did, in one line each.
- What still needs their call: a question to a reviewer that no one answered, a check that also fails on the base, or files that you left out of a commit in step 2.
