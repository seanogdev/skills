---
name: sship
description: Take this branch from uncommitted work to a GitHub pull request that only waits on a person, and stay with it until it gets there. Commit, review and fix before anything is pushed, push, open the pull request if there is none, then wait for its checks and run sfix on every failing check, conflict and review comment that comes in. Use when the user asks to ship the branch or see a pull request through to ready, or another skill hands over finished work to ship. Never merges.
license: MIT
argument-hint: '[base branch | PR number | PR URL] [--skip-local-review] [--review-rounds <n>]'
---

Take the work on this branch from the working tree to a pull request that a person can merge. The person merges. You never do.

`scripts/ship.ts`, in the folder that holds this file, runs each phase. Run it with `node` and its full path. It reads git and GitHub. It writes nothing to the repository or to GitHub except the push and the pull request. On failure it prints an error on stderr and exits 1. When the error is from `gh` (no network, a VPN, an expired sign-in), tell the user and stop: only they can fix it.

The sibling skill `sfix` takes review findings, comments, conflicts and failing checks to a conclusion. The `review` and `address` phases hand their work to it. Load it with your harness's skill tool. If it is not installed, stop and tell the user.

## A pull request in the arguments

When the first argument of `$ARGUMENTS` is a pull request number (`123` or `#123`) or URL, ship that pull request, not the current branch. Take the argument out of `$ARGUMENTS`: the pull request gives the base.

```bash
gh pr view <number or URL> --json url,headRefName,isCrossRepository,state
```

- When `state` is not `OPEN`, tell the user and stop.
- When the URL names a repository other than the one you are in, or `isCrossRepository` is `true` (a fork), tell the user and stop: `publish` pushes to `origin`.
- When the current branch is `headRefName`, run the loop here.
- Otherwise, get a worktree on `headRefName`. Use the one that `git worktree list` shows for it, or make one with `git fetch origin <headRefName>` and `git worktree add <path> <headRefName>`, next to the main checkout unless the repository says where worktrees go. Run every command of the loop in that worktree. Leave the user's checkout as it is.

## The loop

```bash
node <skill-folder>/scripts/ship.ts next [$ARGUMENTS]
```

It prints JSON with the `phase` to do now, the `reason`, and the facts that the phase needs. It exits 10 when you act, 20 when you wait, and 0 when the loop ends.

Do the phase that it names, then run `next` again. Never pick a phase yourself. Between phases, tell the user in one line what changed and what you did.

Pass the base branch from `$ARGUMENTS` until the pull request exists. After that the pull request gives the base. Pass the options in `$ARGUMENTS` to every `next` and `watch`. `--skip-local-review` takes out the review phase, so the pull request's checks and reviewers are its only review. `--review-rounds <n>` sets how many review rounds run without a clean result before the loop parks (default 3); on an open pull request, at most 2 run before it pushes.

## Phases

**branch**: make a new branch for the change.

**commit**: commit the work of this change in small commits that each do one thing. Stage each file by its path. `next` ignores a file in `changes` that has a `hold` (it may hold a secret, or it sets rules); commit one only when the user named it or this session made it for this change. Leave out build output, logs and large binaries that the repository does not track today. Ask the user about each file that you leave out: they commit it, stash it or delete it, since `next` asks for a commit while it is there. Put a scratch file that this session made, such as a test harness or a temporary config, outside the worktree.

**pull**: someone pushed to the branch. Run `git pull --no-rebase`.

**publish**: when `pr` is `null`, write the title and the body first. When the repository or your harness has a skill whose description says that it writes a pull request body, load it and write the body with it; a repository skill comes before a harness skill. Fill `template` when it has one, and put that skill's content under the template's headings. Write the body for a reader who was not in this session. Say what the change does and why before you say how. When the change shows on a screen, such as a page, a component or a terminal UI, show it in the body with screenshots, as before and after when the base shows the old state, each with a caption that says what to look at: a reviewer trusts a screenshot of the result sooner than a description of it. Use the screenshots this session already took, such as `sqa`'s evidence, or take them from the running change. When it runs in a browser, `sqa` is installed and the session has none, run `sqa` on the pull request after `publish` opens it, before the next `next`: it adds its screenshots to the body. Show a change to text output, such as a CLI's, as that output in a code block. Put the body in a file. `pr.mine` is `false`: ask before you push to someone else's pull request. Before `publish` opens a pull request, run each check that the repository's `AGENTS.md`, `CLAUDE.md` or contributing guide says must pass before one opens, such as a `verify` command: `publish` runs `gh pr create` itself, so a hook on that command does not fire.

```bash
node <skill-folder>/scripts/ship.ts publish <base> [--title <title> --body-file <file> [--attach '<file>#<alt text>']...]
```

Give each image or video that the body shows as an `--attach`, with an absolute path. A `![alt text](./file.png)` reference in the body becomes the uploaded file.

It pushes without force, opens the pull request when the branch has none, and returns `{url, created}` once GitHub shows the pull request at the local `HEAD`. When `created` is `false`, compare the description with `git diff <base>...HEAD`. Where the branch no longer matches it, write the new body with the same skill, with a new screenshot for each screen the branch has changed since, and run `publish` again with `--body-file`, and `--title` or `--attach` when they change: it edits the open pull request, and it refuses a body file that is missing or empty.

**review**: every diff gets a clean local review before it is pushed, so the review's fixes land before a pull request, its checks or its reviewers see them. Each unpushed commit that changes the code comes back here, also on a pull request that is open. A diff that is already on the pull request is not reviewed again here: its checks and reviewers review it, and their findings come back as `address`. On an open pull request, fixes get at most two local rounds, then `publish` pushes them: a local round answers sooner than the pull request does, and the pull request's reviewers see the result.

```bash
node <skill-folder>/scripts/ship.ts review
```

It prints the `range` to review, `since` and `rounds` so far. The first review covers the whole branch, and `since` is `null`. Each later review covers only the changes since the last review: `since` is the commit that it reviewed, and `range` starts at a tree that merges `since` into the newest base that `HEAD` contains, so a merge of the base adds only its conflict resolutions. Get a review of `range`, and only `range`, from a reviewer who did not write it. Use the first of these that exists:

1. A review command, agent or skill that the repository defines for itself, in its project skills or in its `AGENTS.md`, `CLAUDE.md` or contributing guide.
2. A review skill in your harness: one whose description says that it reviews a branch, a pull request, or the changes since a commit. When more than one fits, take the one that covers the most kinds of defect.
3. The brief below.

Tell a command or a skill to review only `git diff <range>`. If it takes only a commit to review from, give it `since`, or `<base>` when `since` is `null`. Use the same reviewer on every round, also for a small change: `range` makes a later round smaller, not lighter. Leave lockfiles and generated files out of the diff, with a `':!<path>'` pathspec for each. When a reviewer has returned nothing after 15 minutes, stop it and use the results of the reviewers that returned.

Run a skill or the brief in a subagent with a fresh context when your harness has one, unless the skill dispatches its own reviewers. If it has none, read the skill or the brief again and do the review yourself as a separate pass. Whichever you use reports findings and changes no file; when a skill offers to apply its fixes, decline.

> Review the change in `<range>` on this branch: `git diff <range>`. Read the rest of the branch only for context, and report only on what `<range>` changes. A conflict marker that the diff removes is the author's resolution of a conflict, not a marker in a commit. Report findings only. Change no file.
>
> Look for real defects: a bug, a regression, a security hole, a broken contract with a caller, a missing test for new behaviour, a rule broken that the repository writes down (`AGENTS.md`, `CLAUDE.md`, contributing and style guides). Read the code at each line before you report it, and trace the path from a real caller.
>
> For each finding give the file and line, what is wrong, the evidence, and the fix you suggest. Report "no findings" if there are none.

Record the result before you commit or change anything. `ship.ts` refuses a result for a diff other than the one that `ship.ts review` printed.

- No defects: `ship.ts review --clean`. A round that finds only nits (wording, naming, or a style point that no written rule asks for) is clean. Fix the nits that make the change better, and decline the rest with a reason in the report. The next round reviews only those fixes.
- Defects to fix before the push: `ship.ts review --found <n>`, with `n` the number of defects, then take them through `sfix` as findings already in the session. Fix the nits that came with them in the same pass.

Both record `HEAD` as the commit that the next review starts from.

`ship.ts` keeps the `diffId` of each clean review in the user's cache folder (`$XDG_CACHE_HOME/sship`, or `~/.cache/sship`), under the branch until the pull request exists, so a clean merge of the base does not need a new review. When the file is gone, the next run reviews again.

**address**: run `sfix` on the pull request. `reason` says what it is for: a conflict, failing checks, or comments and threads with no reply from you. Commit the fixes and stop before you push them: `next` reviews them locally, pushes them, then comes back here to post the replies. When the fixes are already pushed, post the replies.

**watch**: checks are still running. Run `ship.ts watch` in the background, so that the session stays free and you get notified when it exits. Run one for each pull request: stop an earlier one before you start another. It exits 0 for every phase, so read the phase from its JSON. It polls GitHub each minute and prints the same JSON as `next` once the phase changes. A workflow run that GitHub has queued but not started counts as a running check. Just after a push, before any check has run, it waits up to 10 minutes for checks to start, so a push that CI has not picked up yet does not read as passing; a repository with no CI reaches `ready` after that. It gives up 3 hours after the last push. It waits only on checks: once they finish and only a reviewer's answer is left, it exits with `ready` at once, because a review can take days. It reads only GitHub, so the worktree can go while it runs. When a later phase needs a change, check out the branch again first. If it fails, fix a local cause such as an expired `gh` sign-in and start it again.

**park**: before the pull request exists, the review has run `reviewRounds` times without a clean result. Show the user the findings that keep coming back and ask how to go on. To accept the change as it is, run `ship.ts review`, then `ship.ts review --clean`.

**ready**, **done** and **stop**: go to the report. `ready` means the review is clean, the checks pass and every comment has a reply, so the pull request waits on a person. `pr.unresolved` lists each open thread whose last comment is yours: a reply that settled it but did not resolve it, or a question that waits on a reviewer. When it is not empty, run `sfix` once on the pull request before the report: it resolves the settled threads and leaves the questions open. Run `/sship` again when a reviewer answers.

## Several pull requests

When the user names more than one pull request or branch, run one loop for each, in parallel subagents when your harness has them. Give each its own worktree on that branch, never a shared checkout. A subagent's working directory can reset between commands, so tell it to run every command against the worktree's absolute path. Tell each to stop at `ready`, `done`, `stop` or `park`, or at a question only the user can answer, and to send any update after its final report as a message, since some harnesses deliver one report per run. Relay each result to the user as it lands, then give one table across the pull requests.

## Rules

- Never merge the pull request, never enable auto-merge, and never close it.
- Push only new commits on top. A conflict gets a merge of the base, never a rebase.

## Report

Tell the user:

- The pull request link, and its state: ready, merged, closed, checks still running at the deadline, or parked.
- What each review found and what happened to each finding, in the table that `sfix` gives.
- Each phase after the first push: what changed and what you did, in one line each.
- What still needs their call: a question to a reviewer that no one answered, with the link from `pr.unresolved`, a check that also fails on the base, or files that you left out of a commit.
