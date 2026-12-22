---
name: spr
description: Write or update a pull request's title and body for the person who reviews it, covering everything the diff does, with screenshots of anything that shows on screen and the reports written about it attached as PR artifacts. Use when writing or updating a PR body, or when another skill needs one.
license: MIT
argument-hint: '[PR number or URL]'
metadata:
  credits:
    - skill: pr
      author: Matt Pocock
      url: 'https://github.com/mattpocock/skills/blob/main/skills/engineering/pr/SKILL.md'
    - skill: show-me
      author: Dex Horthy
      organisation: Humanlayer
      url: 'https://github.com/humanlayer/skills/blob/main/plugins/show-me/skills/show-me/SKILL.md'
---

Write the body for a reviewer who was not in the session. It describes the pull request as it stands, so that nothing in the diff surprises them: every sentence is about the code that merges and what it does for users, callers or whoever deploys it. The road there stays out: dead ends, side quests, review rounds and their findings, local setup or tool trouble, and how the session ran.

The `scripts/` paths below are relative to the directory that holds this file, so expand each one to a full path before you use it.

## 1. Gather

- Run `node scripts/gather.ts [<number or URL>]` for the PR in the arguments, or the current branch's. It prints the `pr` (its `title`, `body`, `number` and `url`, or `null` before one exists), the `base` and the `range` to diff, the repository's PR `templates` with their text, the `glossary`, and whether gh can publish `artifacts`.
- The whole change: `git diff <range>` (lockfiles and generated files only by name), the commit messages, and every linked issue or ticket for the why.
- The glossary, for the repository's domain words.

Done when you can name each group of files in the diff and the reason it changed.

## 2. Write

When the repository has a template, fill its headings and put the sections below under the ones that match. Otherwise use this:

```markdown
## Summary

<what changes and why, in one or two sentences>

<diagram, diff-sketch, or tree>

## Evidence

<screenshots, or before and after output>

## Merge Danger

**Door:** <one-way or two-way>

<optional: description>

**Blast Radius:** <how far a mistake reaches, in a few words: this screen, one feature, app-wide, CI only>

<optional: potential ramifications of merge>

**Proof:** <proven, partly or unproven, only with a risk rating>

<what the tests show a user would see, and what they miss>
```

Skip preambles and keep prose brief: a body grows with what the reviewer must know, not with the size of the diff. Write each change as its headline: what it does for users or callers, and why. The detail behind it, such as each input a rule now accepts or rejects, when an event fires, or how each old rule maps to its new one, stays in the diff and the tests. Name a set of cases by what they share ("the new email rule is stricter on rare address forms") and let the reviewer open the diff for the list. When the reviewer does need the detail, make it scannable: under its headline, a short list or a table with one point to a line, in plain words. A fix says what no longer goes wrong, in the same sentence. The title says what the change does, in the imperative. Fill a template heading with the least that answers it.

Done when each group of files from step 1 shows up in the body: a behaviour change gets its own line, and every mechanical change (a rename, a move, a type migration, a dependency bump) shares one line that names the kinds of change, not each instance.

### Summary

Lead with what changes for the user or the caller and why, then pick the smallest view that makes the key point clear.

- Show logic or an algorithm as pseudocode:

```text
on(save)
  if content is unchanged
    return cached result
  write new content
  return fresh result
```

- Show runtime control flow as a call tree:

```text
submitForm
  createSession
    persistPrompt
    launchAgent
  navigateToSession
```

- Show UI structure as a component tree, including state and module boundaries that matter:

```text
<SessionPage> (apps/example/src/routes/session.tsx)
  useSessionEvents()
  <SessionToolbar>
    <RunSkillButton> (packages/ui)
```

- Show file responsibility or a broad refactor as a shallow file tree of folders, never a list of changed files: GitHub shows those.

```text
src/
├── commands/       # parses user actions
├── sessions/       # owns session state
└── transport/      # sends API requests
```

- Show component interaction, control flow, or data flow with Mermaid:

```mermaid
sequenceDiagram
    participant User
    participant UI
    participant Daemon
    User->>UI: choose command
    UI->>Daemon: send expanded prompt
    Daemon-->>UI: stream result
```

- Use `diff` when the point is what changes and the surrounding shape already exists. Match the diff shape to the topic, such as a component tree, a file layout, a call tree or a control flow:

```diff
 submitForm
   createSession
     persistPrompt
+    expandSkillMention
     launchAgent
-  navigateToSession
+  navigateToSession
+    subscribeToEvents
```

- Show the whole block when most of it is new, when omitted context would hide ownership or order, or when the reader needs a copyable target shape.

Place each visual next to the short text it supports, and keep only the calls, files, props, states and boundaries the point needs. One view is usual, several are fine, all of them is too many.

### Evidence

Concrete evidence that the change works, before and after.

**Screenshots** come first whenever the change shows on a screen. Use the captioned screenshots a QA run of this change already took. When your caller says a QA run will follow, take none: the update after it adds QA's. Otherwise take them: run the app from the branch for the after, and from a worktree at the base for the before, with whatever browser tool you have. Take each pair at one viewport, one crop and one theme, with the same kind of data. When no app or browser tool can run, say so in this section.

Show each state the change alters. When the change is meant to leave the screen as it was, such as a refactor or a migration, show only the screens most likely to break, and say the rest matched; every other screenshot goes in the QA report artifact. Lay them out as a table, one row for each state, with the columns caption, before and after, or caption and screenshot when there is no before. Each caption says what the image shows and what to look at, and is also its alt text.

Local paths render nowhere but your machine, so each image is uploaded with the body. Save the body file in the folder that holds the screenshots and write each image as `![caption](./<name>.png)`. Put the body file and any screenshots you take in a folder that gets cleaned up on its own, either under the temporary directory your harness gives the session or from `mktemp -d`. Refer to it by absolute path, since a relative path lands in the checkout.

**Execution** is the evidence when nothing shows on screen: the test that fails before and passes after, in pseudocode, or the command output that changed. Leave out checks that CI runs on the PR, such as the typecheck, lint and test suite: the PR shows them.

**Artifacts** hold the reports written about this change that are too long for the body. When `gather.ts` reports `artifacts`, publish each one on the PR (step 4) and link it from this section as `[<what it shows>](artifact:<name>)`; the body keeps only the screenshots and lines a reviewer needs at a glance, such as one line on what a QA run covered and what it could not check, never its table of scenarios. Each report is for the same reviewer as the body, so the road there stays out of it too. Without the extension, put a short summary of each report here instead.

An artifact is a Markdown document, with images attached, or an HTML page:

| Artifact                                               | Type     | Publish it when                                                     |
| ------------------------------------------------------ | -------- | ------------------------------------------------------------------- |
| QA report with its screenshots and videos              | Markdown | a QA run tested this change in a browser                            |
| Performance report with its baseline and final numbers | Markdown | a performance pass measured this change                             |
| Test results, or a benchmark run                       | Markdown | the output is longer than the few lines Evidence shows              |
| Coverage, Lighthouse or bundle-size report             | HTML     | a tool wrote it as a page, so publish the page it wrote             |
| Interactive prototype or diagram                       | HTML     | the reviewer needs to click through a flow a screenshot cannot show |

The plan, review findings and session notes stay out: they are the road there.

### Merge Danger

Describe whether it's a one-way or two-way door. You can walk back through two-way doors, but not one-way doors. A PR that is cheap to roll back is lower risk. Changes that involve destructive actions or hard-to-reverse decisions are one-way doors.

The blast radius is the potential impact or scope of the changes introduced by this PR. Consider all possibilities. Examples are layout shift, breakages for consumers, mobile responsiveness, etc.

When your caller gives you a risk rating, its reach (this screen, one feature or app-wide) is the blast radius, and the code that uses the change, from its reasons, goes under it. Add **Proof** with its proof rating and what the tests show and miss. Without a rating, leave **Proof** out.

## 3. Update

An update rewrites the body to describe the PR as it now stands, as if it were the first version. Start from the template or the layout in step 2, not from the old body: patching the old one keeps its layout, and any detail step 2 leaves out. Keep what a person added that still holds, such as a note to reviewers or a ticket link. Check each note about the base, the stack or a linked PR against its current state. Retake any screenshot whose state the new commits change, and republish each artifact whose report changed: using the same name replaces it with a new version tied to the head commit. An unchanged one needs only its link in the body.

## 4. Send

When another skill opens the PR, hand it the title, the body file, and each image the body references as `--attach '<file>#<caption>'`; once the PR exists, send the artifacts as below. Otherwise send it all yourself:

```bash
node scripts/send.ts <PR URL> --body-file <file> [--title <title>] [--artifact '<report>#<name>']...
```

The URL works from any folder, while a number only works inside the repository. The script publishes each artifact with the images its report references, fills in each `artifact:<name>` link, uploads every image the body references, and reads the body back. When a `./` path, a line of gh output or an unfilled link is left in it, it lists them as `problems` and exits 1: fix the body file and send it again.
