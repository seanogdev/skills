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
| 🔧 [`sfix`](#-sfix)                    | Work every bit of feedback through        |
| 🚀 [`sship`](#-sship)                  | Get a PR ready for a person to review     |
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

Feedback comes from everywhere: PR comments, red CI, QA reports, ticket threads. `sfix` works through all of it until every item reaches a conclusion.

```sh
npx skills add seanogdev/skills -s sfix
gh skill install seanogdev/skills skills/sfix
```

## 🚀 sship

Getting a PR to the point where it only waits on a person takes a dozen small chores. `sship` commits, reviews and fixes before anything is pushed, opens the PR, then chases checks, conflicts and comments. It never merges.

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

`git branch` shouldn't need scrolling. `stidy` deletes merged local branches and their worktrees, for one branch, one repo or every repo in your home folder. It never touches the remote.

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

[`npx skills`](https://github.com/vercel-labs/skills) works with any agent. [`gh skill`](https://cli.github.com/) is in preview in the GitHub CLI, and `gh skill search` finds this repo through its `agent-skills` topic.

## 🤖 Claude Code plugin

The repo is a Claude Code plugin and its own marketplace:

```
/plugin marketplace add seanogdev/skills
/plugin install seanog-skills@seanogdev
```
