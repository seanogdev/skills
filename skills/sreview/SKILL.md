---
name: sreview
description: Review a change for design, tests, correctness, intent and safety, leading with whether it is the simplest, most idiomatic solution for its codebase. The change can be uncommitted work, a branch, a diff, or a link the user pastes. Use when the user asks to review something or to review it again, asks whether it is overengineered or idiomatic, or wants a review posted on a PR. Not for answering review feedback already given, or for changing code.
license: MIT
argument-hint: '[nothing for the current changes, a branch, a PR number or URL, or several] [note about the author]'
metadata:
  credits:
    - skill: code-review
      author: Matt Pocock
      url: 'https://github.com/mattpocock/skills/blob/main/skills/engineering/code-review/SKILL.md'
    - skill: review
      author: Lauren Tan
      url: 'https://github.com/poteto/noodle/blob/main/.agents/skills/review/SKILL.md'
    - skill: code-review-and-quality
      author: Addy Osmani
      url: 'https://github.com/addyosmani/agent-skills/tree/main/skills/code-review-and-quality'
    - skill: code-review
      author: Anthropic
      organisation: Claude Code
---

The review is the deliverable: read and report, and leave every file as you found it.

Each `scripts/` and `references/` path below is relative to the directory that holds this file. Expand it to a full path before you use it. Keep working files in one directory from `mktemp -d`, called `$DIR` below.

## Phase 0: Target

1. Read the arguments: one or more PRs (number or URL), a branch, or nothing, which means the current branch plus its uncommitted and untracked changes. Any other text is a note about the author or what to focus on.
2. With several PRs, run every phase once per PR and write one report each. A finding that spans them goes on the newest and names the other.
3. Decide whose code it is: `mine` in what `fetch.ts` (a PR) or `work.ts` (a branch) returns in Phase 1.

## Phase 1: Gather

For a PR, run `node scripts/fetch.ts <PR> > "$DIR/fetch.json"`. It returns the PR with its reviews, threads and comments, and those on up to 15 PRs and issues it links or is linked from. It warns on stderr when it left older items or further links out.

Work in a checkout of the PR's repo; when the current directory is not one, clone it into `$DIR` with `gh repo clone <repo> "$DIR/repo" -- --filter=blob:none`. Fetch both ends from the remote that points at the repo (`git remote -v`): `git fetch <remote> <baseOid> <headOid>`. Read the change as `git diff <baseOid>...<headOid>`, whole files as `git show <headOid>:<path>`, and search the head with `git grep <pattern> <headOid>`. Stay on the branch you found the checkout on.

For a branch, run `node scripts/work.ts "$DIR" [<branch>] > "$DIR/work.json"`, with no branch for the current one. It writes the diff against the default branch to `committed.diff`, and for the current branch its uncommitted changes to `uncommitted.diff` and its `untracked` files to the list; read all three.

Then write these down:

- **Intent**: what the change sets out to do, from the linked issues, the description, related and superseded PRs, and the commit messages, quoted.
- **Settled points**: every point already raised on this PR or a related one that the author answered with a reason, or that the description explains. These are not raised again.
- **Earlier review**: on a re-review, the user's earlier points. A re-review is a PR with a `lastReview` (the user's newest review of it), or one already reviewed in this session. Fetch its commit, then read what changed since: `git diff <lastReview.commit> <headOid>`, or `git range-diff <baseOid> <lastReview.commit> <headOid>` when the head was force-pushed past it. When the commit cannot be fetched, review the whole change and still account for every earlier point.
- **History**: when the change is the user's own and this session wrote it, every approach tried and abandoned, every workaround, every check loosened. This is how a leftover is told apart from a design. Otherwise the commit log stands in.
- **Architecture brief**: how the codebase is built where the change touches it. Read `AGENTS.md`, `CLAUDE.md`, `CONTRIBUTING`, `REVIEW.md`, any architecture notes, and the neighbouring code of every changed module. Record the layers, where each kind of logic lives, and the established patterns for errors, state, data access, naming and tests, with a file cited for each.
- **Reader**: who reads the review. For someone else's code, the user's note about the author, or failing that their merged-PR count here (`authorMergedPRs`): a newcomer to the codebase gets the repo context behind each finding spelt out, a regular gets it named. For the user's own code, write tersely.

When your caller gives you a brief file, an earlier round of review wrote what it holds: read the intent and the architecture brief from it, add only what this diff needs that it lacks, and write what you add back to it. When it is empty, write yours to it. When the caller wrote or shipped the change, build the intent and the brief from the sources above, not from its account of what the change does or why it is built this way: that account would lead the review.

Phase 1 is done when you hold the full diff, the intent, the settled points, the earlier review if any, the history, the architecture brief and the reader.

## Phase 2: Lenses

There are five lenses, each defined in its own file: `references/design.md`, `references/tests.md`, `references/correctness.md`, `references/intent.md` and `references/safety.md`. Skip the tests lens only when the change touches no tests and adds no behaviour. Run the safety lens only when the change touches a trust boundary or stored data: input from outside the process, permission checks, secrets, deletes and other irreversible operations, migrations, stored or wire formats, or dependencies.

Read every lens file you run and work through each lens yourself, one after another, giving each its full pass, and test each finding by Phase 3's steps 1 to 4 before you write it down. Launch subagents only when the change is large enough that each lens's search is a sizeable job of its own (many files across several modules) and you have a tool for launching them: then launch one per lens in a single message so they run together, and give each the diff commands and refs, the intent, the settled points, the architecture brief, the path of its lens file to read in full, and the **Finding** section below verbatim.

### Finding

A finding is about the code and what it does. How the author ran the PR (screenshots, the template, changesets, its size, how the description is written) is theirs to choose; raise it only where a repo doc says it is required, and cite that doc.

Return each finding with:

- `path:line` on the head side (the base side for a removed line), plus a start line for a range.
- The lens, and a one-line summary.
- **Effect**: what goes wrong, and for whom: the user, a caller, the data, or the next person to change this code.
- **Cause**: the mechanism, in the order it runs.
- **Fix**: starting with a verb, naming the existing code it follows by file and line.
- **Evidence**: what you read and searched to establish it, including the search that shows something already exists or is missing.

Zero findings is a valid result.

## Phase 3: Challenge

When you ran the lenses yourself, you tested each finding as you wrote it: do only step 5 and the severities here. Otherwise wait for every lens, then test each finding yourself, against the source and not the lens's account of it:

1. Read the whole file and the callers, and find the mechanism. Drop a finding whose mechanism you cannot trace.
2. Look for what disproves it: a guard, a type, a test, a settled point, a repo doc that chose this on purpose. Drop it when one holds.
3. Run the same check on the base. A defect the base already has is **pre-existing**, unless the change makes it newly reachable or worse.
4. Check the fix against the real signatures and call sites of what it uses and changes. When you cannot confirm the fix, keep the finding and drop the fix.
5. Merge findings that share one cause, in any words or on any line.

Then give each finding a severity:

- **Blocking**: the change gives a user or caller a wrong result, loses or corrupts data, or opens a security hole.
- **Suggestion**: everything else that survived, including every design finding.
- **Pre-existing**: on the base already.

Phase 3 is done when every finding has been traced, checked against the base, and given a severity or dropped.

## Phase 4: Report

One report per PR or branch:

1. A heading naming the PR or branch.
2. **Verdict**: one paragraph answering whether this is the simplest, most idiomatic solution for this codebase. When one structural change matters more than the rest, lead with it: that is the review.
3. On a re-review, **Earlier points**: each of the user's earlier points as fixed, answered (with the author's reason), or still open.
4. An index table: number, severity, lens, `path:line`, summary.
5. The findings, numbered, blocking first and pre-existing last. Each is headed `N. severity · lens: summary`, gives `path:line`, then the effect in one sentence, the cause, and the fix.

Write in plain language at the level the reader needs. Name concrete inputs and sizes: "a 500-row list fires 500 requests", not "N+1 in the render path". State each point once, as a statement; ask a question only when the answer is genuinely the author's to give. Every line either states a finding or supports one.

For the user's own code, the report is the end of the run. For someone else's, end by asking whether to post it as a review on the PR, with any changes the user wants first.

## Phase 5: Post

Only once the user approves the draft, and for the user's own PR only when they ask. The review posts under the user's name, so write every comment in their voice.

Write `$DIR/draft.json`:

```json
{
  "body": "@author, then the verdict, then any finding that has no line",
  "comments": [{ "path": "src/a.ts", "line": 42, "startLine": 40, "side": "RIGHT", "body": "the finding" }]
}
```

- One comment per finding, anchored on the line it names. `startLine` and `side` are optional; `side` is `LEFT` only for a removed line.
- Open a blocking finding's comment with **Blocking:** and a pre-existing one's with **Pre-existing:**. Then give the effect, the cause and the fix.
- Add a `suggestion` block only when its content replaces exactly the anchored lines, from `startLine` to `line`, and applying it resolves the finding completely. Otherwise describe the fix in prose.

Run `node scripts/post.ts --dry-run "$DIR/fetch.json" < "$DIR/draft.json"` and read what it prints: comments on lines outside the diff move into the body. Then post with `node scripts/post.ts "$DIR/fetch.json" < "$DIR/draft.json"`. It refuses when the PR has new commits since `fetch.ts` read it; review those commits first, then fetch again. Give the user the review's URL.
