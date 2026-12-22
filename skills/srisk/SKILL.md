---
name: srisk
description: Rate how much proof a change needs before it merges, from where a mistake in it could show up and what its tests already prove, and say whether to skip QA, take a screenshot, or QA it in the browser and on which screens. Use when the user asks how risky a change is or whether it needs QA, or another skill asks whether to QA a change.
license: MIT
argument-hint: '[base branch] [what the change is for]'
metadata:
  credits:
    - skill: merge-risk
      organisation: Warp
      url: 'https://github.com/warpdotdev/common-skills/blob/main/.agents/skills/merge-risk/SKILL.md'
    - skill: assess-patch-risk
      organisation: OpenAI
      url: 'https://github.com/openai/plugins/blob/main/plugins/codex-security/skills/assess-patch-risk/references/risk-rubric.md'
    - skill: risk-assess
      author: sd0xdev
      url: 'https://github.com/sd0xdev/sd0x-dev-flow/blob/main/skills/risk-assess/references/risk-dimensions.md'
---

Rate the change on two scales, **reach** and **proof**, then read the verdict off the table. Rate from evidence: what uses the changed code and what the tests check. Diff size isn't evidence: two lines in a shared button can break every screen that uses it.

This is a quick call. When a TypeSafe key is set, Jev, a fast classification model, rates the two scales; otherwise you do. Open a file only to settle a rating.

## 1. Gather

Keep working files in a folder from `mktemp -d`, called `$DIR`. Run `node <skill-folder>/scripts/reach.ts [base] > "$DIR/reach.json"` in the checkout, where `<skill-folder>` is the folder holding this file. It compares the current branch, uncommitted changes included, against the base and prints JSON: the test files the change touches (`changedTests`) and, for each other changed file except lockfiles, whether it sits in a **shared** place (a component library, layout, global style, router, store, auth, config), how many files use it (`users`), the folders they sit in, cut to the first two levels (`areas`, so features under `src/features/` all count as one area), how many files use those (`usersOfUsers`, `null` when there are more than ten direct users), a `sample` of them, and the `tests` that import it. It matches imports by file name and path, so a count can be off by a few, and it misses users that reach a file only through a barrel file or a dynamic import whose path is built at run time.

Write the diff to `$DIR/diff.patch`: `git diff <merge-base>` with the untracked files. Get what the change is for from the caller, the ticket or the commit messages.

## 2. Ask Jev

Run `node <skill-folder>/scripts/rate.ts "$DIR/reach.json" "$DIR/diff.patch" "<what the change is for>"`. With `TYPESAFE_API_KEY` set, it sends the reach facts, the diff and the intent to TypeSafe's API, asks the questions in steps 3 and 4 and whether the change is sensitive in the way step 5 describes, and prints each rating with its confidence and the `verdict` from the table in step 5. That verdict already includes the move toward QA for a sensitive change. `SRISK_JEV_MODEL` picks the model (default `jev-latest`).

- `provider` is `jev` and `unsure` is empty: take its ratings and verdict, read the diff, and go to step 5 for the screens or scenarios.
- `unsure` names a scale: Jev split its answer, so rate that scale yourself in step 3 or 4.
- `provider` is `null`: no key, no credit left, or the call failed, as `reason` says. Read the diff and rate both scales yourself.

## 3. Rate reach: where could a mistake show up?

- **This screen**: only the screen or component the change is for. Its files have no users, or users only inside that screen.
- **One feature**: a few screens in one area of the app, such as the reports pages. The users sit in one feature folder.
- **App-wide**: screens across features, or every screen. A shared file with users in several `areas`, a design-system component, a layout, a global style or token, routing, auth or permissions, a store or data layer that several features read, app config or a dependency bump.

Take the widest reach of any changed file. A change whose diff and users touch nothing a person sees in the running app, such as a script, a test, docs or a server path no screen calls, needs no rating: the verdict is **skip**.

## 4. Rate proof: do the checks that ran show what a user would see?

- **Proven**: a test renders or drives the changed behaviour through what a user acts on, such as a component, end-to-end or visual-snapshot test, asserts the result, and passed at this commit. For a change with app-wide reach, the tests cover the other places that use it too.
- **Partly**: tests check the logic but not how it renders, or the screen the change is for but not the other places that use it.
- **Unproven**: no test observes the change, or it changes how something looks and nothing captures that.

## 5. Verdict

| Reach       | Proven     | Partly     | Unproven   |
| ----------- | ---------- | ---------- | ---------- |
| This screen | skip       | skip       | screenshot |
| One feature | skip       | screenshot | QA         |
| App-wide    | screenshot | QA         | QA         |

Move one cell toward QA when the change touches money, permissions, personal data or something a user can't undo, such as a delete or a send.

- **skip**: the tests carry the proof.
- **screenshot**: one picture of each screen named shows it works. Name each screen and the state it is in.
- **QA**: drive it in a browser. Name each scenario: where to go, what to do, and what a user should see. For app-wide reach, add three to five places from `sample` that use the changed code in different ways, such as different variants, layouts or screen sizes, and a scenario for each.

## 6. Report

```
Risk: <skip | screenshot | QA>, rated by <Jev and its model | you>
Reach: <this screen | one feature | app-wide>, because <the users or shared place that set it>
Proof: <proven | partly | unproven>, because <the tests that do or do not show it>
<for screenshot: each screen and state. For QA: each scenario, one line each>
```

The run ends with the report: don't change code or take screenshots.
