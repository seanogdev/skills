---
name: ship
description: Commit and push the work on this branch, open a GitHub pull request if there is none, review the change, fix what the review finds, then watch the pull request and take every failing check, conflict and review comment to a conclusion until it is merged or closed, for up to 7 days. Never merges.
license: MIT
argument-hint: '[base branch]'
disable-model-invocation: true
---

Take the work on this branch from the working tree to a pull request that a person can merge, and keep it there. Commit, push, open the pull request, review it, fix it, then watch it. The person merges. You never do.

`$ARGUMENTS` holds what the user typed after the skill name. It is empty when they gave nothing.

The sibling skill `address-pr` takes review findings, comments, conflicts and failing checks to a conclusion. Steps 4 and 5 hand their work to it. Load it with your harness's skill tool. If it is not installed, stop and tell the user.

## 1. Find the branch

Pick the base. A branch in `$ARGUMENTS` wins, with a leading remote name such as `origin/` removed. Then the base of an open pull request for this branch: `gh pr view --json baseRefName,url,state,author`. Then the remote default branch: `git symbolic-ref refs/remotes/origin/HEAD`.

Find the pull request. `gh pr view` without an argument finds the open pull request for the current branch. A closed or merged one does not count: the push in step 3 opens a new one.

When the pull request's author is not the signed-in user (`gh api user --jq .login`), ask before you push to it.

When the current branch is the base, make a new branch for the work. Name it for what the change does, and follow the repository's naming rules for branches.

## 2. Commit

Read `git status` and `git diff`. Commit the work of this change. Stage each file by its path, never with `git add -A` or `git add .`.

Leave these out unless the user named them, or this session made them for this change. Ask about each one that you leave out:

- A file that may hold a secret: `.env` files, keys, tokens, credentials.
- A file that sets rules for tools or agents: CI workflows, git hooks, `CODEOWNERS`, `AGENTS.md`, `CLAUDE.md`, the `.claude/` folder, `.mcp.json`.
- A build output, a log, or a large binary that the repository does not track today.

Split the work into small commits that each do one thing. Follow the repository's rules for commit messages.

When nothing is staged and the branch has no commit ahead of the base, stop and tell the user that there is nothing to ship.

## 3. Push and open the pull request

Push: `git push -u origin HEAD`. Never force-push.

When there is no open pull request, open one against the base with `gh pr create --base <base> --title <title> --body-file <file>`. Fill the repository's pull request template when it has one (`.github/pull_request_template.md` and the other places GitHub reads). Write the body for a reader who was not in this session. Say what the change does and why before you say how. Follow the repository's and the user's rules for pull requests.

When an open pull request exists, compare its description with `git diff <base>...HEAD`. Update the description where the branch no longer matches it.

Step 3 is done when `gh pr view --json url,headRefOid` shows the pull request at the local `HEAD`.

## 4. Review

Get a review from a reviewer who did not write the change. Dispatch a subagent with a fresh context when your harness has one. If it does not, read the brief again and do the review yourself as a separate pass. When the repository defines its own review command or agents, give the reviewer those.

> Review the change between `<base>` and `HEAD` on this branch: `git diff <base>...HEAD`. Report findings only. Change no file.
>
> Look for real defects: a bug, a regression, a security hole, a broken contract with a caller, a missing test for new behaviour, a rule broken that the repository writes down (`AGENTS.md`, `CLAUDE.md`, contributing and style guides). Read the code at each line before you report it, and trace the path from a real caller.
>
> For each finding give the file and line, what is wrong, the evidence, and the fix you suggest. Report "no findings" if there are none.

The review is done when it returns findings or an explicit "no findings".

Take the findings through `address-pr` as findings already in the session. Then push the fixes.

## 5. Watch

Record the deadline once, when this step first starts: 7 days from now, as epoch seconds (`date +%s` plus 604800).

Repeat this loop until the pull request is merged or closed, or the deadline passes:

1. Run `address-pr` on the pull request. It handles new comments, conflicts and failing checks, and waits for the checks on the head.
2. Start the watcher in the background, so that the session stays free and you get notified when it exits. `scripts/watch.sh` is in the folder that holds this file. Use its full path:

   ```bash
   bash <skill-folder>/scripts/watch.sh <pr-url> <deadline>
   ```

   It polls the pull request each minute. It prints one line and exits when something changes:
   - `merged` or `closed`: go to step 6.
   - `deadline`: go to step 6.
   - `changed: ...`: it names each field that changed. A new comment or review, a failing check, a new head commit, or a change between conflicting and mergeable. Go back to item 1.
   - `error: ...`: read it, fix the cause if it is local, such as an expired `gh` sign-in, and start the watcher again. If you cannot fix it, go to step 6.

Between passes, tell the user in one line what changed and what you did about it.

While you watch:

- Never merge the pull request, never enable auto-merge, and never close it.
- Push only new commits on top. A conflict gets a merge of the base, never a rebase.
- When a person pushes to the branch, pull their commits (`git pull --ff-only`) before your next change.

## 6. Report

Tell the user:

- The pull request link, and its state: merged, closed, or open at the deadline.
- What the review found and what happened to each finding, in the table that `address-pr` gives.
- Each watch pass: what changed and what you did, in one line each.
- What still needs their call: a question to a reviewer that no one answered, a check that also fails on the base, or files that you left out of a commit in step 2.
