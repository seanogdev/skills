# Skills 🧰

Agent skills for the tedious parts of shipping code: planning, reviewing, chasing feedback, merging and cleaning up after yourself. They work in Claude Code and in any agent that reads `SKILL.md`.

Pick the ones you want, or grab the lot.

| Skill                                  | What it does                              |
| -------------------------------------- | ----------------------------------------- |
| 🗺️ [`splan`](#%EF%B8%8F-splan)         | Agree the plan before any code            |
| 🔍 [`sreview`](#-sreview)              | Ask if this is the simplest fix           |
| ✂️ [`ssimplify`](#%EF%B8%8F-ssimplify) | Clear out what the agent left behind      |
| ⚡ [`sperf`](#-sperf)                  | Find the real speed wins                  |
| 🧪 [`sqa`](#-sqa)                      | Test it in a real browser                 |
| 🔧 [`sfix`](#-sfix)                    | Answer feedback that's already landed     |
| 🚀 [`sship`](#-sship)                  | Take a branch all the way to a ready PR   |
| 🔀 [`smerge`](#-smerge)                | Resolve conflicts without breaking things |
| 🧹 [`stidy`](#-stidy)                  | Delete merged branches and worktrees      |
| 📋 [`scopy`](#-scopy)                  | Copy replies that paste cleanly into chat |

Or jump to [installing them all](#-all-of-them) or the [Claude Code plugin](#-claude-code-plugin).

## 🗺️ splan

Your agent started coding before you'd agreed on what to build. `splan` turns every question into a numbered proposal that carries its recommendation, so planning is mostly typing `accept`.

```sh
npx skills add seanogdev/skills -s splan
gh skill install seanogdev/skills skills/splan
```

## 🔍 sreview

Most reviews catch the typos and miss the 200 lines that didn't need writing. `sreview` first asks whether the change is the simplest, most idiomatic fix for its codebase, then checks the tests, correctness and intent.

```sh
npx skills add seanogdev/skills -s sreview
gh skill install seanogdev/skills skills/sreview
```

## ✂️ ssimplify

Agents leave things behind: a duplicate helper, a dead branch, a workaround nothing needs any more. `ssimplify` goes over the whole body of work for reuse, simplification and leftovers, then applies the fixes that suit the architecture.

```sh
npx skills add seanogdev/skills -s ssimplify
gh skill install seanogdev/skills skills/ssimplify
```

## ⚡ sperf

"It's slow" isn't a ticket. `sperf` hunts one area of the code for real wins in latency, memory, throughput, load time or perceived speed.

```sh
npx skills add seanogdev/skills -s sperf
gh skill install seanogdev/skills skills/sperf
```

## 🧪 sqa

Green tests don't mean the button works. `sqa` drives the running app in a browser against a written test plan and reports what passed and what failed, with captioned screenshots as proof.

```sh
npx skills add seanogdev/skills -s sqa
gh skill install seanogdev/skills skills/sqa
```

## 🔧 sfix

Reviewers left comments, CI went red and QA filed a report. `sfix` makes one pass through what's there. It fixes what holds up and pushes back on what doesn't, then asks you about the calls that are yours to make.

```sh
npx skills add seanogdev/skills -s sfix
gh skill install seanogdev/skills skills/sfix
```

## 🚀 sship

The code is done but the PR isn't. `sship` commits, reviews, pushes and opens it, then stays with it and runs `sfix` each time a check fails or a comment lands. It stops once only a person's review is left, and never merges.

```sh
npx skills add seanogdev/skills -s sship
gh skill install seanogdev/skills skills/sship
```

## 🔀 smerge

Merge conflicts are where good code gets quietly broken. `smerge` resolves them, has the resolution reviewed, fixes what the review finds and pushes.

```sh
npx skills add seanogdev/skills -s smerge
gh skill install seanogdev/skills skills/smerge
```

## 🧹 stidy

`git branch` shouldn't scroll. `stidy` deletes merged local branches and their worktrees, plus the branch you're on once the remote has all its commits. It covers one branch, one repo or every repo you have, and never touches the remote.

```sh
npx skills add seanogdev/skills -s stidy
gh skill install seanogdev/skills skills/stidy
```

## 📋 scopy

Paste an agent's reply into Slack and the markdown falls apart. `scopy` copies the last reply as markdown that survives Slack, Teams and Discord.

```sh
npx skills add seanogdev/skills -s scopy
gh skill install seanogdev/skills skills/scopy
```

## 📦 All of them

```sh
npx skills add seanogdev/skills --all -g
gh skill install seanogdev/skills
```

`-g` installs at user level. Leave it off to install into the current project. `npx skills update` keeps them fresh, and `npx skills add seanogdev/skills -l` lists them without installing anything.

[`npx skills`](https://github.com/vercel-labs/skills) works with any agent. [`gh skill`](https://cli.github.com/) is in preview in the GitHub CLI.

## 🧩 What they need

Most of the skills run small TypeScript scripts, so they need Node 22.18 or later. The ones that work on branches and PRs need the [GitHub CLI](https://cli.github.com/), signed in.

`sqa` drives a browser through the `agent-browser` CLI or a Playwright or Chrome DevTools MCP, and says so in its report when it has none.

## 🤖 Claude Code plugin

The repo is a Claude Code plugin and its own marketplace:

```
/plugin marketplace add seanogdev/skills
/plugin install seanog-skills@seanogdev
```
