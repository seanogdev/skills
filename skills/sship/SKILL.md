---
name: sship
description: Take this branch from uncommitted work to a GitHub pull request that only waits on a person. Commit, simplify, review and fix, push, open the pull request, then stay with it and run sfix on every failing check, conflict and review comment, and QA it when it changes what people see or do in the app. Use when the user asks to ship the branch or see a pull request through to ready, or another skill hands over finished work to ship. Never merges.
license: MIT
argument-hint: '[base branch | PR number | PR URL] [--skip-local-review] [--review-rounds <n>] [--skip-qa]'
---

Take the work on this branch to a pull request a person can merge.

## The loop

```bash
node scripts/ship.ts next [$ARGUMENTS]
```

It prints JSON: the `phase` to do now, the `reason`, the facts the phase needs, and `instructions`, the path of the file that says how to do that phase. Read that file before you act, unless you already read it in this session and it is still in context. Do the phase, then run `next` again; never pick a phase yourself. Between phases, tell the user in one line what changed and what you did. The loop ends at `ready`, `done`, `stop` or `park`.

Exit codes 10 (act), 20 (wait) and 0 (the loop is over) are all normal. On 1 it prints an error. When the error comes from `gh` (no network, a VPN, an expired sign-in), tell the user and stop: only they can fix it.

Pass the base branch from `$ARGUMENTS` to every `next`, `watch` and `review` until the pull request exists. Pass the options to every `next` and `watch`: `--skip-local-review`, `--review-rounds <n>` (rounds without a clean result before the loop parks, default 3) and `--skip-qa`.

`ssimplify`, `sreview`, `sfix` and `sqa` do the work the phases hand out. Load each with your harness's skill tool. If one is not installed, stop and tell the user. Whenever you run `sfix`, tell it to leave the pull request description alone.

## Limits

These hold in every phase:

- Never merge the pull request, never enable auto-merge, and never close it, even when asked: a person does that.
- Push only new commits on top, never with force. A conflict gets a merge of the base, never a rebase.
- When `pr.mine` is `false`, it is someone else's pull request: ask before you push.
- Commit a file that has a `hold` in `changes` (it may hold a secret, or it sets rules) only when the user named it or this session made it for this change.

## A pull request in the arguments

When the first argument is a pull request number or URL, ship that pull request, not the current branch. Drop the argument from `$ARGUMENTS`, and get its checkout first:

```bash
node scripts/ship.ts worktree <number or URL> [--path <dir>]
```

Pass `--path` when the repository says where worktrees go. Run every command of the loop in the `checkout` it prints, and leave the user's checkout as it is. On an error, tell the user and stop.

## Several pull requests

Run one loop for each, in parallel subagents when your harness has them, each in its own worktree. A subagent's working directory can reset between commands, so tell it to run every command against the worktree's absolute path. Tell each to stop when its loop ends, or at a question only the user can answer, and to send any update after its final report as a message, since some harnesses deliver one report per run. Relay each result to the user as it lands, then give one table across the pull requests.
