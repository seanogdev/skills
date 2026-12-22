---
name: sship
description: Take this branch from uncommitted work to a GitHub pull request that only waits on a person, and stay with it until it gets there. Commit, simplify, review and fix before anything is pushed, push, open the pull request if there is none, then wait for its checks and run sfix on every failing check, conflict and review comment that comes in, and QA it in a subagent when it changes what people see or do in the app. Use when the user asks to ship the branch or see a pull request through to ready, or another skill hands over finished work to ship. Never merges.
license: MIT
argument-hint: '[base branch | PR number | PR URL] [--skip-local-review] [--review-rounds <n>] [--skip-qa]'
---

Take the work on this branch from the working tree to a pull request a person can merge. The person merges it; you never do.

`scripts/ship.ts`, in the folder that holds this file, runs each phase. Run it with `node` and its full path. It reads git and GitHub, and writes nothing to the repository or to GitHub except the push, the pull request, and the worktree for a pull request named in the arguments. On failure it prints an error to stderr and exits 1. When the error comes from `gh` (no network, a VPN, an expired sign-in), tell the user and stop: only they can fix it.

Four sibling skills do the work this one hands out. In the `review` phase, `ssimplify` cleans up the change and `sreview` reviews it; in the `review` and `address` phases, `sfix` takes findings, comments, conflicts and failing checks to a conclusion; and in the `qa` phase, `sqa` tests the change in the browser. Load each with your harness's skill tool. If one is not installed, stop and tell the user.

## A pull request in the arguments

When the first argument of `$ARGUMENTS` is a pull request number (`123` or `#123`) or URL, ship that pull request, not the current branch. Drop the argument from `$ARGUMENTS`: the base comes from the pull request.

```bash
node <skill-folder>/scripts/ship.ts worktree <number or URL> [--path <dir>]
```

It stops with an error when the pull request is not open, comes from a fork, or is in another repository: tell the user and stop. Otherwise it prints the `checkout` of its branch: the one `git worktree list` shows, this one included, or a new worktree it fetches and adds beside the main checkout. Pass `--path` when the repository says where worktrees go. Run every command of the loop in `checkout`, and leave the user's checkout as it is.

## The loop

```bash
node <skill-folder>/scripts/ship.ts next [$ARGUMENTS]
```

It prints JSON with the `phase` to do now, the `reason`, and the facts the phase needs. It exits 10 when it's your turn to act, 20 when you should wait, and 0 when the loop is over.

Do the phase it names, then run `next` again. Never pick a phase yourself. Between phases, tell the user in one line what changed and what you did.

Pass the base branch from `$ARGUMENTS` to every `next` and `review` until the pull request exists; after that, the base comes from the pull request. Pass the options in `$ARGUMENTS` to every `next` and `watch`. `--skip-local-review` skips the review phase, so the pull request's checks and reviewers are its only review. `--review-rounds <n>` sets how many review rounds run without a clean result before the loop parks (default 3); on an open pull request, at most 2 run before it pushes. `--skip-qa` skips the qa phase.

## Phases

**branch**: make a new branch for the change. When the `reason` is a detached `HEAD`, a subagent has probably checked out a commit in this worktree: switch back to the branch instead, and bring along any commit made since.

**commit**: commit the work of this change in small commits that each do one thing, staging each file by its path. `next` ignores a file in `changes` that has a `hold` (it may hold a secret, or it sets rules); commit one only when the user named it or this session made it for this change. Leave out build output, logs and large binaries the repository doesn't already track. Ask the user about each file you leave out: they commit, stash or delete it, since `next` keeps asking for a commit while it's there. Put any scratch file this session made, such as a test harness or a temporary config, outside the worktree.

**pull**: someone pushed to the branch. Run `git pull --no-rebase`.

**publish**: when `pr` is `null`, write the title and the body first. When the repository or your harness has a skill whose description says it writes a pull request body, write the body with it in a subagent on a mid-tier model when your harness lets you pick its model, and give it the brief for the body, `base`, `template` and the paths of any QA report and screenshots; otherwise load it here. Without `--skip-qa`, when the branch changes something a running app shows, tell it the `qa` phase takes any screenshots, so it takes none. Prefer a repository skill to a harness one. When `template` is set, fill it in and put that skill's content under the template's headings. Write the body to a file, for a reader who wasn't in this session, and say what the change does and why before you say how. When `pr.mine` is `false`, ask before you push: it is someone else's pull request. Before `publish` opens a pull request, run each check the repository's `AGENTS.md`, `CLAUDE.md` or contributing guide says must pass before one opens, such as a `verify` command, unless it already passed at `HEAD`: `publish` runs `gh pr create` itself, so a hook on that command does not fire.

```bash
node <skill-folder>/scripts/ship.ts publish <base> [--title <title> --body-file <file> [--attach '<file>#<alt text>']...]
```

Pass each image or video the body shows as an `--attach`, and reference it in the body where it belongs, by its path relative to the body file's folder, as `![alt text](./file.png)`: gh replaces that reference with the uploaded file and appends any attachment the body does not reference to the end. Writing the body file into the folder that holds the screenshots keeps each reference `./<name>`. `publish` refuses an attachment the body doesn't reference.

It pushes without force, opens the pull request when the branch has none, and returns `{url, created}` once GitHub shows the pull request at the local `HEAD`. When `created` is `false`, compare the description with `git diff <base>...HEAD`. Where the branch no longer matches it, write the new body with the same skill and run `publish` again with `--body-file`, and `--title` or `--attach` when they change: it edits the open pull request, and it refuses a body file that is missing or empty.

**review**: every diff gets a clean local review before it is pushed, so the review's fixes land before a pull request, its checks or its reviewers see them. Each unpushed commit that changes the code comes back here, even when the pull request is already open. A diff already on the pull request is not reviewed again here: its checks and reviewers review it, and their findings come back as `address`. On an open pull request, fixes get at most two local rounds, then `publish` pushes them: a local round answers sooner than the pull request does, and the pull request's reviewers see the result.

```bash
node <skill-folder>/scripts/ship.ts review [base]
```

It prints the `range` to review, `since` and `rounds` so far. The first review covers the whole branch, and `since` is `null`. Each later review covers only the changes since the last review: `since` is the commit it reviewed, and `range` starts at a tree that merges `since` into the newest base that `HEAD` contains, so a merge of the base adds only its conflict resolutions. Keep a **brief file** for the loop's reviewers, in a folder from `mktemp -d`. On the first review, when `since` is `null`, run `ssimplify` on the branch before anything else, so the review reads the simplified change, unless the skill that handed over the work says it already ran it. Give it `range`, the history of the work when this session has it, and the commit at which the checks last passed when you know it. It applies its fixes but doesn't commit them. Once it has given its summary, commit them and run `ship.ts review` again so `range` includes them. Later rounds skip it: they review fixes, not finished work.

Then review `range`, and only `range`, with `sreview`, in a subagent with a fresh context when your harness has one, so the reviewer is not the one who wrote the change; without one, read `sreview` again and run it yourself as a separate pass. Tell it to review only `git diff <range>`, with a `':!<path>'` pathspec for each lockfile and generated file, to report without posting, to leave the worktree on its branch, and give it the brief file: empty on the first round, and on later rounds what earlier reviewers wrote to it. As the source of the intent, give it the user's request, ticket or agreed plan as written, when you have one. Tell it nothing about how the work was built or why: no history, no account of a choice, no claim that something was checked or works. The reviewer builds its own picture from the diff and the repository, so the author's view does not lead it. A conflict marker the diff removes is the author's resolution of a conflict. A later round reviews fixes, not the design: tell it to run only the behaviour lens.

Record the result as soon as the review ends or, for a clean round, once you have committed its nit fixes. It counts for the commit `ship.ts review` printed, so anything else committed since then gets the next round.

- No defects: a round with no blocking finding, whose suggestions are only nits (wording, naming, or a style point that no written rule asks for) and pre-existing points, is clean. Fix and commit the nits that improve the change, decline the rest with a reason in the report, then run `ship.ts review --clean`, with `--nits` when nit fixes are all you committed since the review: they get no round of their own.
- Defects to fix before the push: `ship.ts review --found <n>`, with `n` the number of defects, then take them through `sfix` as findings already in the session. Fix the nits that came with them in the same pass.

The next review starts from the commit this one covered, or from `HEAD` after `--nits`.

`ship.ts` keeps the `diffId` of each clean review in the user's cache folder (`$XDG_CACHE_HOME/sship`, or `~/.cache/sship`), under the branch until the pull request exists, so a clean merge of the base doesn't need a new review. If the file is gone, the next run reviews again.

**address**: run `sfix` on the pull request, and tell it to fix failing checks without waiting on the pending ones, and to skip its description update: `watch` waits on the checks and `publish` updates the description. `reason` says what it is for: a conflict, failing checks, or comments and threads with no reply from you. Commit the fixes and stop before you push them: `next` reviews them locally, pushes them, then comes back here to post the replies. When the fixes are already pushed, post the replies.

**watch**: checks are still running. Run `ship.ts watch` in the background, so the session stays free and you're notified when it exits. Run one per pull request, stopping an earlier one before you start another. It exits 0 for every phase, so read the phase from its JSON. It polls GitHub every minute and prints the same JSON as `next` once the phase changes. A workflow run that GitHub has queued but not started counts as a running check. Just after a push, before any check has run, it waits up to 10 minutes for checks to start, so a push that CI has not picked up yet does not read as passing; a repository with no CI reaches `qa` or `ready` after that. It gives up 3 hours after the last push. It waits only on checks: once they finish and only a reviewer's answer is left, it exits at once, with `qa` or `ready`, because a review can take days. It reads only GitHub until someone pushes to the branch, so the worktree can go while it runs. When a later phase needs a change, check out the branch again first. If it fails because of `gh`, tell the user and stop, and start it again once they have fixed it. Fix any other local cause yourself and start it again. When you run as a subagent, wait for `watch` inside your run instead of in the background: a subagent's run ends when it stops working, and nothing reaches it after that.

**qa**: no local review is left to run and the checks pass. Run `node <skill-folder>/scripts/ship.ts qa` first: it records that QA was decided, so a later run of the loop does not decide again. Then decide what the change needs from what it can alter for a person using the app: read the diff and the code that uses what it touches, and count every behaviour the brief says only the browser can show.

- **Nothing a person sees or does**, such as a script, a test, docs or a server path no screen calls: run no QA, and run `ship.ts next`.
- **Only how one screen looks**: run `sqa`, and tell it to take one screenshot of that screen in each state the change affects and drive nothing more.
- **Anything else**, or when you can't tell: run `sqa` with the screens and behaviours the change can reach. For shared code, such as a design-system component, a layout, routing or permissions, add three to five places that use it in different ways.

Run `sqa` on the pull request in a subagent with a fresh context, in the background when your harness allows, so its browser work stays out of this context, this session stays free, and you can stop it when the user asks for more changes. Give it the checkout's absolute path and the pull request URL, and tell it to leave no code change behind, to leave commits, pushes and the PR description to you, and to return the verdict, the path of its `report.md`, and each screenshot's path and caption. When no subagent can run here, as when this loop itself runs in a subagent, run `sqa` here under the same rules: this context is already apart from the user's session.

When every scenario passes, update the body with the PR-body skill as **publish** does, giving it the report and the screenshots. When one fails, run `sfix` with the QA report as the feedback. A flaky or blocked scenario is not a pass: say so in the body, and name it in your report as something for the user to check. Then run `ship.ts next`.

**park**: there is no pull request yet, and the review has run `reviewRounds` times without a clean result. Show the user the findings that keep coming back and ask how to proceed. To accept the change as it is, run `ship.ts review`, then `ship.ts review --clean`.

**ready**, **done** and **stop**: go to the report. `ready` means no local review is left to run, the checks pass and every comment has a reply or, when it asks for nothing, a 🎉, so the pull request is waiting on a person. `pr.unresolved` lists each open thread whose last comment is yours: a reply that settled it without resolving it, or a question waiting on a reviewer. When there are any, run `sfix` once on the pull request before the report: it resolves the settled threads and leaves the questions open. Tell the user to run `/sship` again when a reviewer answers.

## Several pull requests

When the user names more than one pull request or branch, run one loop for each, in parallel subagents when your harness has them. Give each its own worktree on that branch, never a shared checkout. A subagent's working directory can reset between commands, so tell it to run every command against the worktree's absolute path. Tell each to stop at `ready`, `done`, `stop` or `park`, or at a question only the user can answer, and to send any update after its final report as a message, since some harnesses deliver one report per run. Relay each result to the user as it lands, then give one table across the pull requests.

## Rules

- Never merge the pull request, never enable auto-merge, and never close it.
- Push only new commits on top. A conflict gets a merge of the base, never a rebase.

## Report

Tell the user:

- The pull request link, and its state: ready, merged, closed, checks still running at the deadline, or parked.
- What each review found and what happened to each finding, in the table that `sfix` gives.
- What QA the change needed and why, and the QA verdict and its report when QA ran.
- Each phase after the first push: what changed and what you did, in one line each.
- What still needs their call: a question to a reviewer that no one answered, with the link from `pr.unresolved`, a check that also fails on the base, or files you left out of a commit.
