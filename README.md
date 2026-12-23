# Skills 🧰

Agent skills for the tedious parts of shipping code: planning, reviewing, chasing feedback, merging and cleaning up after yourself. They work in Claude Code and in any agent that reads `SKILL.md`.

```mermaid
flowchart LR
  subgraph PLAN[" PLAN "]
    direction TB
    splan(["🗺️ splan"])
  end
  subgraph BUILD[" BUILD "]
    direction TB
    sbuild(["🛠️ sbuild"])
  end
  subgraph REVIEW[" REVIEW "]
    direction TB
    sreview(["🔍 sreview"])
    ssimplify(["✂️ ssimplify"])
    sperf(["⚡ sperf"])
  end
  subgraph TEST[" TEST "]
    direction TB
    sqa(["🧪 sqa"])
    sdemo(["🎬 sdemo"])
  end
  subgraph SHIP[" SHIP "]
    direction TB
    sship(["🚀 sship"])
    spr(["📝 spr"])
    sfix(["🔧 ↻ sfix"])
  end
  subgraph TIDY[" TIDY "]
    direction TB
    stidy(["🧹 stidy"])
  end
  PLAN ==> BUILD ==> REVIEW ==> TEST ==> SHIP ==> TIDY

  classDef plan fill:#6366f1,stroke:#6366f1,color:#fff,font-weight:bold
  class splan plan
  style PLAN fill:#6366f114,stroke:#6366f1,stroke-width:2px,stroke-dasharray:6 4,color:#6366f1,font-weight:bold
  classDef build fill:#8b5cf6,stroke:#8b5cf6,color:#fff,font-weight:bold
  class sbuild build
  style BUILD fill:#8b5cf614,stroke:#8b5cf6,stroke-width:2px,stroke-dasharray:6 4,color:#8b5cf6,font-weight:bold
  classDef review fill:#0ea5e9,stroke:#0ea5e9,color:#fff,font-weight:bold
  class sreview,ssimplify,sperf review
  style REVIEW fill:#0ea5e914,stroke:#0ea5e9,stroke-width:2px,stroke-dasharray:6 4,color:#0ea5e9,font-weight:bold
  classDef test fill:#10b981,stroke:#10b981,color:#fff,font-weight:bold
  class sqa,sdemo test
  style TEST fill:#10b98114,stroke:#10b981,stroke-width:2px,stroke-dasharray:6 4,color:#10b981,font-weight:bold
  classDef ship fill:#d97706,stroke:#d97706,color:#fff,font-weight:bold
  class sship,spr,sfix ship
  style SHIP fill:#d9770614,stroke:#d97706,stroke-width:2px,stroke-dasharray:6 4,color:#d97706,font-weight:bold
  classDef tidy fill:#e11d48,stroke:#e11d48,color:#fff,font-weight:bold
  class stidy tidy
  style TIDY fill:#e11d4814,stroke:#e11d48,stroke-width:2px,stroke-dasharray:6 4,color:#e11d48,font-weight:bold

  click splan href "https://github.com/seanogdev/skills/blob/main/skills/splan/SKILL.md" "splan" _blank
  click sbuild href "https://github.com/seanogdev/skills/blob/main/skills/sbuild/SKILL.md" "sbuild" _blank
  click sreview href "https://github.com/seanogdev/skills/blob/main/skills/sreview/SKILL.md" "sreview" _blank
  click ssimplify href "https://github.com/seanogdev/skills/blob/main/skills/ssimplify/SKILL.md" "ssimplify" _blank
  click sperf href "https://github.com/seanogdev/skills/blob/main/skills/sperf/SKILL.md" "sperf" _blank
  click sqa href "https://github.com/seanogdev/skills/blob/main/skills/sqa/SKILL.md" "sqa" _blank
  click sdemo href "https://github.com/seanogdev/skills/blob/main/skills/sdemo/SKILL.md" "sdemo" _blank
  click sship href "https://github.com/seanogdev/skills/blob/main/skills/sship/SKILL.md" "sship" _blank
  click spr href "https://github.com/seanogdev/skills/blob/main/skills/spr/SKILL.md" "spr" _blank
  click sfix href "https://github.com/seanogdev/skills/blob/main/skills/sfix/SKILL.md" "sfix" _blank
  click stidy href "https://github.com/seanogdev/skills/blob/main/skills/stidy/SKILL.md" "stidy" _blank
```

`splan` hands its plan to `sbuild` on `go`. `sbuild` builds it, cleans it up with `ssimplify` and hands it to `sship`, which reviews it with `sreview` before it pushes, and runs `sfix` each time a check fails, a conflict appears or a comment lands. `sfix` hands a conflict to `sconflict`, which you can also run yourself, and which runs `sfix` when its own review finds something. Run `scopy` whenever you paste into chat.

## 📦 Install

<details open>
<summary><strong>npx skills</strong>, for any agent</summary>

```sh
npx skills add seanogdev/skills --all -g    # all of them, for every project
npx skills add seanogdev/skills -s sfix     # just one
```

Leave off `-g` to install into the current project only. `npx skills update` keeps them fresh. See [`npx skills`](https://github.com/vercel-labs/skills).

</details>

<details>
<summary><strong>gh skill</strong>, in the GitHub CLI</summary>

```sh
gh skill install seanogdev/skills                # all of them
gh skill install seanogdev/skills skills/sfix    # just one
```

`gh skill` is in preview in the [GitHub CLI](https://cli.github.com/).

</details>

<details>
<summary><strong>Claude Code plugin</strong></summary>

The repo is a Claude Code plugin and its own marketplace:

```
/plugin marketplace add seanogdev/skills
/plugin install seanog-skills@seanogdev
```

</details>

### What they need

Most of the skills run small TypeScript scripts, so they need Node 22.18 or later. The ones that work on branches and PRs need the GitHub CLI, signed in.

`sqa` drives a browser through the `agent-browser` CLI or a Playwright or Chrome DevTools MCP, and says so in its report when it has none.

`sdemo` records with `agent-browser` and `ffmpeg` and voices with the ElevenLabs CLI through `pnpm dlx`, so it needs an ElevenLabs API key. It runs on macOS only.

`scopy` copies with `pbcopy`, so it only works on macOS.

## 🎁 What's in the box

| Skill                                  | What it does                              |
| -------------------------------------- | ----------------------------------------- |
| 🗺️ [`splan`](#%EF%B8%8F-splan)         | Agree the plan before any code            |
| 🛠️ [`sbuild`](#%EF%B8%8F-sbuild)       | Build it test-first, then ship it         |
| 🔍 [`sreview`](#-sreview)              | Review design, behaviour and tests        |
| ✂️ [`ssimplify`](#%EF%B8%8F-ssimplify) | Clear out what the agent left behind      |
| ⚡ [`sperf`](#-sperf)                  | Find the real speed wins                  |
| 🧪 [`sqa`](#-sqa)                      | Test it in a real browser                 |
| 🎬 [`sdemo`](#-sdemo)                  | Show it working in a narrated video       |
| 🔧 [`sfix`](#-sfix)                    | Answer feedback that's already landed     |
| 🚀 [`sship`](#-sship)                  | Take a branch all the way to a ready PR   |
| 📝 [`spr`](#-spr)                      | Write a PR body a reviewer can follow     |
| 🔀 [`sconflict`](#-sconflict)          | Resolve conflicts without breaking things |
| 🧹 [`stidy`](#-stidy)                  | Delete merged branches and worktrees      |
| ⬆️ [`sbump`](#%EF%B8%8F-sbump)         | Upgrade everything the repo pins          |
| 🔁 [`sretro`](#-sretro)                | Make the next session go better           |
| 📋 [`scopy`](#-scopy)                  | Copy replies that paste cleanly into chat |

### 🗺️ [splan](skills/splan/SKILL.md)

Your agent started coding before you'd agreed on what to build. `splan` turns every question into a numbered proposal that carries its recommendation, so planning is mostly typing `accept`.

**Try:** `/splan add CSV export to the reports page`

### 🛠️ [sbuild](skills/sbuild/SKILL.md)

The plan is agreed and now it needs building. `sbuild` builds from the plan, a ticket or a prompt, test-first at the seams the plan names, clears out what it left behind with `ssimplify`, and commits in small steps. Then it runs `sship` to review it and take it to a pull request that only waits on a person.

**Try:** reply `go` once `/splan` agrees the plan, or `/sbuild <ticket>`

### 🔍 [sreview](skills/sreview/SKILL.md)

Most reviews catch the typos and miss the 200 lines that didn't need writing. `sreview` reads the linked issues, the earlier discussion and the code around the change, then reviews its design, its behaviour (is it correct, does it do what was asked, is it safe, is it accessible) and its tests. It traces every finding in the source before you see it, skips points the author has already answered, and marks old bugs as pre-existing. Its verdict leads with whether this is the simplest, most idiomatic fix, and once you approve, it posts the review as inline comments on the PR.

**Try:** "Review this. Is it overengineered?"

### ✂️ [ssimplify](skills/ssimplify/SKILL.md)

Agents leave things behind: a duplicate helper, a dead branch, a workaround nothing needs any more. `ssimplify` goes over the whole body of work for reuse, simplification, efficiency, fixes made at the wrong depth, leftovers, and shortcuts such as TODOs, type escapes and weakened tests. It applies the fixes that follow the codebase's own patterns, runs the checks before and after, and hands you the calls that need a new pattern or a product decision. With `--review` and a PR, it posts the findings as review comments and leaves the fixes to the author.

**Try:** `/ssimplify`

### ⚡ [sperf](skills/sperf/SKILL.md)

"It's slow" isn't a ticket. `sperf` hunts one area of the code for real wins in latency, memory, throughput, load time or perceived speed. It measures a baseline against the floor the hardware allows, confirms each win before reporting it, and ranks the wins by gain against cost, each with a guard that fails if the cost comes back. Ask it to fix them and it measures every change and reverts the ones that don't pay.

**Try:** "Why is the dashboard so slow to load?"

### 🧪 [sqa](skills/sqa/SKILL.md)

Green tests don't mean the button works. `sqa` drives the running app in a browser against a written test plan and reports what passed and what failed, with captioned screenshots as proof.

**Try:** "QA this branch in the browser"

### 🎬 [sdemo](skills/sdemo/SKILL.md)

A reviewer believes a change they can watch. `sdemo` records the browser as it clicks through the change, narrates each step out loud, cuts the pauses while the agent thinks, and attaches the video to the PR. It runs on macOS.

**Try:** "Record a demo of this for the PR"

### 🔧 [sfix](skills/sfix/SKILL.md)

Reviewers left comments, CI went red and QA filed a report. `sfix` makes one pass through what's there. It tests each claim against the code, fixes what holds up and pushes back on what doesn't, then asks you about the calls that are yours to make. On a PR it also fixes failing checks and conflicts, replies to each thread with the commit that fixed it, and resolves what's settled.

**Try:** "Address the PR feedback"

### 🚀 [sship](skills/sship/SKILL.md)

The code is done but the PR isn't. `sship` commits it, cleans it up with `ssimplify` unless `sbuild` already did, reviews it with `sreview`, pushes and opens the PR, QAs it in the browser when it changes what people see or do, then stays and runs `sfix` each time a check fails, a conflict appears or a comment lands. It stops once only a person's review is left, and never merges.

**Try:** `/sship`

### 📝 [spr](skills/spr/SKILL.md)

A PR body that retells the session tells the reviewer everything except what merges. `spr` writes it for someone who was not there: what the change does and why, a picture of its shape, screenshots before and after for anything on screen, and how hard the merge is to walk back and how far a mistake would reach. `sship` uses it to open the PR, and on an update it rewrites the body to match the branch as it stands.

**Try:** "Write the PR description"

### 🔀 [sconflict](skills/sconflict/SKILL.md)

Merge conflicts are where good code gets quietly broken. `sconflict` resolves and pushes the plain ones. A resolution that took judgement gets a review first, and `sfix` on what it finds.

**Try:** "This PR has conflicts, sort them out"

### 🧹 [stidy](skills/stidy/SKILL.md)

`git branch` shouldn't scroll. `stidy` deletes merged local branches and their worktrees, plus the branch you're on once the remote has all its commits. It covers one branch, one repo or every repo you have, and never touches the remote.

**Try:** `/stidy --repo`

### ⬆️ [sbump](skills/sbump/SKILL.md)

"Update the dependencies" usually means the ones in `package.json`. `sbump` also takes the runtime, the package manager, CI actions, container images and any binary a script downloads, fixes what breaks, and tells you what it held back, why, and what would release it.

**Try:** "Bump my dependencies"

### 🔁 [sretro](skills/sretro/SKILL.md)

Your agent makes the same mistake next week because nothing around it changed. `sretro` digests days of session logs across your projects, or just this one, finds what keeps coming up, traces each problem to its cause, and proposes the fix where it will hold: a lint rule or hook before another line in `AGENTS.md`. Pick findings by number and it applies them, then checks any instructions it wrote with Claude Code's own `prompt-audit`.

**Try:** `/sretro the last 3 days`, or `/sretro` at the end of a session

### 📋 [scopy](skills/scopy/SKILL.md)

Paste an agent's reply into Slack and the markdown falls apart. `scopy` copies the last reply as markdown that survives Slack, Teams and Discord.

**Try:** "Copy that for Slack"

## 🪟 Session pane

`session-pane` is a Claude Code plugin that keeps a pane beside the chat for the session's repo: the PR's status and checks, uncommitted changes, dev-server ports, links to the worktree, VS Code and GitHub, your other sessions, and the PRs awaiting your review with a short summary of each. Its buttons run the skills above, and End session runs `stidy` and then stops the session. It works in Claude Code only, and installs from the same marketplace:

```
/plugin marketplace add seanogdev/skills
/plugin install session-pane@seanogdev
```

## 📄 License

MIT. See [LICENSE](LICENSE).
