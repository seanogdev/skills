---
name: sreview
description: Review a change for design, behaviour and tests, leading with whether it is the simplest, most idiomatic solution for its codebase. The change can be uncommitted work, a branch, a diff, or a link the user pastes. Use when the user asks to review something or to review it again, asks whether it is overengineered or idiomatic, or wants a review posted on a PR. Not for answering review feedback already given, or for changing code.
license: MIT
argument-hint: '[nothing for the current changes, a branch, a range, a PR number or URL, or several PRs] [note about the author]'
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

The `scripts/` paths below are relative to this file's directory; expand them to full paths before using them. Keep working files in one directory from `mktemp -d`, called `$DIR` below.

## Phase 0: Target

1. Read the arguments: one or more PRs (number or URL), a branch, a range (`<start>...<end>`, or a `git diff` command from your caller), or nothing, which means the current branch plus its uncommitted and untracked changes. Any other text is a note about the author or what to focus on.
2. With several PRs, run every phase once per PR and write one report each. A finding that spans them goes on the newest and names the other.
3. Decide whose code it is: `mine` in what `fetch.ts` (a PR) or `work.ts` (a branch) returns in Phase 1. Treat a range as the user's own unless you're told otherwise.

## Phase 1: Gather

For a PR, run `node scripts/fetch.ts <PR> > "$DIR/fetch.json"`. It returns the PR with its reviews, threads and comments, plus up to 15 PRs and issues it links to or is linked from, each with its own. It warns on stderr when it has left out older items or further links.

Work in a checkout of the PR's repo; when the current directory is not one, clone it into `$DIR` with `gh repo clone <repo> "$DIR/repo" -- --filter=blob:none`. Fetch both ends from the remote that points at the repo (`git remote -v`): `git fetch <remote> <baseOid> <headOid>`. Read the change as `git diff <baseOid>...<headOid>`, whole files as `git show <headOid>:<path>`, and search the head with `git grep [<options>] <pattern> <headOid>`. Leave the checkout on the branch you found it on.

For a branch, run `node scripts/work.ts "$DIR" [<branch>] > "$DIR/work.json"`, with no branch for the current one. It writes the diff against the default branch to `committed.diff` in `$DIR`, or against `--base <ref>` when the branch is stacked on another one. When it finds no default branch, it takes only the last commit: check `range` in its output. For the current branch it also writes the uncommitted changes to `uncommitted.diff` and lists the `untracked` files in its JSON output. Read both diffs and every untracked file.

For a range, the diff is the caller's command exactly as given, exclusions included, and neither script is needed. Its start can be a tree instead of a commit: `git diff <start> <end>`, `git show` and `git grep` accept one, but `git merge-base` and `<start>...<end>` fail on it, and `git log <start>..<end>` lists the whole history.

When the commit is in a shell variable, write `"${head}:<path>"` with the braces: zsh reads the `:l` in `$head:lib/a.ts` as a modifier and mangles the name.

Then write these down:

- **Intent**: what the change sets out to do, from the linked issues, the description, related and superseded PRs, and the commit messages, quoted.
- **Settled points**: every point already raised on this PR or a related one that the author answered with a reason, or that the description explains. Don't raise these again.
- **Earlier review**: on a re-review, the user's earlier points. A re-review is a PR with a `lastReview` (the user's newest review of it), or one already reviewed in this session. Fetch its commit, then read what changed since: `git diff <lastReview.commit> <headOid>`, or `git range-diff <baseOid> <lastReview.commit> <headOid>` when the head was force-pushed past it. When the commit cannot be fetched, review the whole change and still account for every earlier point.
- **History**: when the change is the user's own and this session wrote it, every approach tried and abandoned, every workaround, every check loosened. This is how you tell a leftover from a deliberate design. Otherwise, use the commit log.
- **Architecture brief**: how the codebase is built where the change touches it. Read `AGENTS.md`, `CLAUDE.md`, `CONTRIBUTING`, `REVIEW.md`, any architecture notes, and the neighbouring code of every changed module. Record the layers, where each kind of logic lives, and the established patterns for errors, state, data access, naming and tests, with a file cited for each.
- **Reader**: who reads the review. For someone else's code, the user's note about the author, or failing that their merged-PR count here (`authorMergedPRs`): a newcomer to the codebase gets the repo context behind each finding spelt out, a regular gets it named. For the user's own code, leave out the background they already know.

If your caller gives you a brief file, its contents come from an earlier round of review: read the intent and the architecture brief from it, add only what this diff needs and it lacks, and write your additions back to it. If it's empty, write yours to it. When the caller wrote or shipped the change, build the intent and the brief from the sources above, not from its account of what the change does or why it's built this way, because that account would bias the review.

Phase 1 is done when you hold the full diff, the intent, the settled points, the earlier review if any, the history, the architecture brief and the reader.

## Phase 2: Lenses

There are three lenses: **design**, **behaviour** and **tests**. Skip the tests lens only when the change touches no tests and adds no behaviour. If your caller limits the round to one lens, run only that one.

Work through each lens yourself, one after another, giving each its full pass, and test each finding by Phase 3's steps 1 to 4 before you write it down. Launch subagents only when you have a tool for it and the change is large enough that each lens's search is a sizeable job of its own (many files across several modules). In that case, launch one per lens in a single message so they run together, and give each the diff commands and refs, the intent, the settled points, the architecture brief, and the full path of this file so it can read its own lens's section and the **Finding** section.

Phase 2 is done when every bullet of every lens you run has been checked against the whole diff.

### Design lens

Answer one question: is this the simplest, most idiomatic way to make this change in this codebase? Judge against the codebase as the architecture brief describes it, never against your general preferences.

Report a problem only when the diff created it, or when the diff fixes a bug the problem caused; code the change merely sits next to is out of scope. Look for:

- **Already exists.** The diff writes something the codebase already has: a helper, component, type, hook, constant, query or pattern. Search the shared modules and the siblings of every changed file, and read the base branch to confirm it was there first. Name the existing thing to use.
- **Parallel values.** The diff creates two things that have to be kept in sync by hand: a copied constant, a list mirrored in two places, state that can be derived from other state, a type restated instead of referenced. Name the single source the other should come from.
- **Speculative generality.** Options, parameters, layers, config or extension points for needs the change does not have: an abstraction with one caller, a wrapper that only forwards, a parameter wider than the function uses (a whole context object passed to make one call on it), an interface with one implementation, a flag nothing sets.
- **Misplaced.** Logic in a layer or module the architecture brief says it does not belong in: feature logic in a shared module, data access in a view, a domain rule in a transport handler. Name where its siblings live.
- **Altitude.** A special case bolted onto shared code instead of a change to the mechanism underneath, or the same conditional on the same shape repeated in several places, which points to a missing model or dispatcher. Also a caller that rewrites what a shared function returns, so two callers get different values for one field. Name the deeper change.
- **Off-idiom.** The change does something the codebase already has an established way of doing (error handling, state, data fetching, naming, dependencies, file layout) and does it differently. Cite two or more places that show the established way. A pattern new to the codebase is a finding when an existing one fits; when none fits, it is a question for the author.
- **A simpler approach.** A different approach that reaches the same result with fewer concepts for a reader to hold. Count them: modules, types, states, branches, values to keep in sync. Sketch the alternative in enough detail that the author could start on it.
- **Leftovers.** Code the change makes unreachable or never reaches: unused exports, parameters, branches, types, dependencies, debug output, commented-out code, compatibility shims for callers that do not exist. Search for every reference, including string and dynamic lookups, before you call it dead.
- **Removable.** Code outside the diff that the change makes removable: the old path a new one replaces, a helper left with one caller, an option every caller now passes the same, a special case the new mechanism covers. Also a change that adds beside existing code where reshaping that code would be smaller. Name the lines to delete.
- **Shortcuts.** The quick way where the codebase has a proper one: a new `TODO`, `FIXME` or `HACK`, a hardcoded value the codebase keeps in config or constants, a type escape (`any`, a cast, `@ts-ignore`), a lint or check suppression, a sleep or retry covering an ordering problem. Name what doing it properly looks like.
- **Wasted work.** Computation or I/O repeated where one result would do, independent operations run one after another, blocking work added to startup or a hot path. Work that grows with input belongs to the behaviour lens.
- **Wordy text.** A comment, doc, prompt or message sentence the reader can infer from the code or its context, or that repeats what is said elsewhere. Name the sentence to delete.

The bar:

- The alternative must remove more than it adds. Weigh code, concepts and values to keep in sync on both sides, in the same units.
- Name the existing code the fix follows, by file and line.
- Where the codebase does it both ways, count the places and follow most of them. A change that takes the minority way, with no reason given in the change, its description or a repo doc, is a finding: state the majority way as the fix outright, without making it depend on a reason you can only guess at, which the author can answer with. Only an even split is taste.
- Skip what a linter, formatter or type checker in this repo already enforces.

### Behaviour lens

Find where the change gives someone a wrong result, does not do what it set out to do, lets someone do what they should not, or shuts out someone who uses a keyboard or assistive technology. Compare what the code did on the base with what it does now, for every changed path, even when the change claims to alter nothing: a change that only moves, renames, retypes or converts code claims no behaviour change. Every wrong result names the concrete input or sequence of events that produces it, traced from a real caller or entry point.

**Correctness.** Look for:

- **Regressions.** Behaviour the base had that the diff removes or changes: a caller of a changed function that now gets something different, a renamed field still read under its old name, a removed branch some path still needs. This includes an edit made only to satisfy a type checker, such as a coercion, a fallback, a filter or a guard, when the consumer acts differently on the new value.
- **Logic.** Wrong conditions, off-by-one, inverted checks, wrong operator, wrong order of operations, state updated in one place but not another.
- **Edges.** Empty, null, missing, zero, duplicate and very large inputs; the error, loading and partial states; first run and repeat run; concurrent or out-of-order events.
- **Errors.** Failures swallowed, logged and ignored, or turned into a silent default; an error path that leaves state half-written.
- **Performance with a size.** Work that grows with input in a way users will feel: name the event, the input size and the cost, such as "a 500-row list fires 500 requests".

**Intent.** Hold the change to the intent from Phase 1, never to requirements you would have written, and quote the line each finding rests on. When no source states the intent, infer it from the code and title, and say it is inferred. Look for:

- **Missing.** A requirement the intent states that the diff does not meet, or meets only in part.
- **Contradicted.** Behaviour that works against the stated intent, or a claim in the description ("handles X", "no behaviour change") that the code does not back.
- **Unasked.** Behaviour the intent did not ask for: a feature, an option, a changed default, a refactor of code the change did not need to touch. It is a finding when it changes behaviour or makes the change harder to review or revert.
- **Dropped from earlier.** A point raised and agreed on a related or superseded PR that this change was meant to carry and does not.

**Safety.** Check these when the change touches a trust boundary or stored data: input from outside the process, permission checks, secrets, deletes and other irreversible operations, migrations, stored or wire formats, or dependencies. Name who can trigger the harm and what they get or what is lost, and read the guards on the way, including middleware, framework defaults and the repo's own helpers. Look for:

- **Untrusted input.** Input from outside the process (a request, a file, a URL, a message, a model's output, an environment value set by someone else) that reaches a query, shell, file path, template, HTML, redirect, deserializer or eval without the escaping or validation the repo uses elsewhere.
- **Permissions.** A check on who may read or do something that is missing, checked only on the client, checked against the wrong object, or skipped on one path to the same action.
- **Secrets and private data.** Keys, tokens or personal data in code, logs, error messages, responses, analytics or client bundles; secrets compared in a way that leaks them.
- **Irreversible operations.** Deletes, overwrites, sends and payments that can run on the wrong target, run twice, or run without the confirmation or soft-delete the repo uses for the same kind of action.
- **Stored data.** Migrations that cannot run on existing rows, or lock or rewrite a large table; changes to a stored or wire format that existing readers, older clients or queued jobs cannot handle; no way back if the deploy is rolled back.
- **Dependencies.** A new or upgraded dependency: what it pulls in, whether it runs install scripts, whether the lockfile change matches the manifest change, and whether the repo already has a dependency that does the job.

**Accessibility.** Check these when the change touches what people see or interact with. Name who is stopped or misled (a keyboard, screen reader, zoom or low-vision user) and at which step, and read what the repo's shared components already handle before you report. Look for:

- **Keyboard.** An action that works only by pointer, hover or drag; a custom control that Tab, Enter, Space, Escape or the arrow keys do not drive as its role promises; a focus order that does not follow the screen; a focus trap, or no visible focus.
- **Focus moves.** Focus lost to the page when the focused element is removed, disabled or replaced; a dialog or menu that does not take focus when it opens or give it back when it closes.
- **Name, role and state.** A control, field or image with no accessible name, or one that does not match its visible label; a clickable element with no role; expanded, selected, checked, invalid or busy state shown only visually; a native element replaced by a generic one.
- **Announcements.** An error, a result or a loading state that appears without being announced or tied to its field.
- **Perception.** Meaning carried by colour alone; text or icon contrast below WCAG AA; content cut off at 200% zoom; motion that ignores the reduced motion setting.

Skip what a linter, type checker or test run in the repo's CI already reports.

### Tests lens

A test earns its place when it goes red if the behaviour it names breaks, and stays green when only the implementation changes. Review every test the diff adds or changes against that, then check the behaviour the diff adds for tests that are missing.

Start from the repo's own rules: testing sections in `AGENTS.md`, `CLAUDE.md`, `CONTRIBUTING` or a testing guide, and the helpers, fixtures and factories its existing tests use. Where the repo has a rule, apply it and cite it. The signs below apply on top.

Signs of a test that does not earn its place:

- **Tautological.** The expected value comes from the code under test, or from the same logic restated, so the test agrees with whatever the code does. Expected values come from the rule: a literal worked out by hand, or a fixture written independently of the code.
- **Cannot go red.** It asserts what its own stub returns, asserts something true by construction, has no assertion, or asserts inside a callback that never runs. Ask: if the line this test covers were deleted or its condition inverted, would the test fail? Trace it through.
- **Stubs the repo's own code.** It replaces a module the repo owns with a fake, so the real code path is never run and the fake drifts from it. Fakes belong at the boundaries the repo does not own (network, clock, randomness, third-party services), unless the repo's rules say otherwise.
- **Changed to pass.** The diff edits an expected value to match new output, loosens an assertion, or skips or deletes a test, without the behaviour change that would justify it. Read the old and new versions side by side.
- **Tests the wiring.** It asserts that one function called another with some arguments, rather than what the user or caller gets.
- **Duplicate.** An existing test already covers the same behaviour at the same level. Name it.
- **Unreadable.** A reader cannot tell from the name and body which rule it checks: long setup that hides the one value that matters, magic numbers, several behaviours in one test.

Missing tests, only where the repo already tests code of this kind (setting up test infrastructure is not this change's job):

- New behaviour with no test that would go red without it.
- A bug fix with no test that reproduces the bug.

Ask for the cheapest test a person can read: name the behaviour, the input and the expected result, and the existing test file and helpers it belongs with. Coverage numbers are not a finding on their own.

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

If you ran the lenses yourself, you already tested each finding as you wrote it, so do only step 5 and the severities here. Otherwise, wait for every lens to finish, then test each finding yourself against the source, not the lens's account of it:

1. Read the whole file and the callers, and find the mechanism. Drop a finding whose mechanism you cannot trace.
2. Look for anything that disproves it: a guard, a type, a test, a settled point, a repo doc that chose this on purpose. If one holds, drop the finding.
3. Run the same check on the base. A defect the base already has is **pre-existing**, unless the change makes it newly reachable or worse. Trace it no further: it needs only its `path:line` and its effect.
4. Check the fix against the real signatures and call sites of what it uses and changes. When you cannot confirm the fix, keep the finding and drop the fix.
5. Merge findings that share a cause, however they are worded and whichever lines they are on.

Then give each finding a severity:

- **Blocking**: the change gives a user or caller a wrong result, loses or corrupts data, opens a security hole, or stops someone who uses a keyboard or assistive technology from completing an action.
- **Suggestion**: everything else that survived, including every design finding.
- **Pre-existing**: on the base already.

Phase 3 is done when every finding has been traced, checked against the base, and given a severity or dropped.

## Phase 4: Report

One report per PR, branch or range:

1. A heading naming the PR, branch or range.
2. **Verdict**: one paragraph answering whether this is the simplest, most idiomatic solution for this codebase. When one structural change matters more than the rest, lead with it: that is the review.
3. On a re-review, **Earlier points**: each of the user's earlier points as fixed, answered (with the author's reason), or still open.
4. An index table: number, severity, lens, `path:line`, summary.
5. The findings, numbered, blocking first. Each is headed `N. severity · lens: summary`, gives `path:line`, then the effect in one sentence, the cause, and the fix.
6. **Pre-existing**: one line each, `path:line` and the effect. These stay out of the index table and the numbering.

Write in plain language at the level the reader needs. Name concrete inputs and sizes: "a 500-row list fires 500 requests", not "N+1 in the render path". State each point once, as a statement; ask a question only when the answer is genuinely the author's to give. Every line either states a finding or supports one, so leave out a list of what you checked and found sound, even when there are no findings.

For the user's own code, the report is the end of the run. For someone else's, end by asking whether to post it as a review on the PR, with any changes the user wants first.

## Phase 5: Post

Only once the user approves the draft, and for the user's own PR only when they ask. The review posts under the user's name, so write every comment in their voice.

Write `$DIR/draft.json`:

```json
{
  "body": "@author, then the verdict, then any finding that has no line, then the pre-existing list",
  "comments": [{ "path": "src/a.ts", "line": 42, "startLine": 40, "side": "RIGHT", "body": "the finding" }]
}
```

- One comment per numbered finding, anchored on the line it names. `startLine` and `side` are optional; `side` is `LEFT` only for a removed line.
- Open a blocking finding's comment with **Blocking:**. Then give the effect, the cause and the fix.
- Add a `suggestion` block only when its content replaces exactly the anchored lines, from `startLine` to `line`, and applying it resolves the finding completely. Otherwise describe the fix in prose.

Run `node scripts/post.ts --dry-run "$DIR/fetch.json" < "$DIR/draft.json"` and read what it prints: comments on lines outside the diff move into the body. Then post with `node scripts/post.ts "$DIR/fetch.json" < "$DIR/draft.json"`. It refuses when the PR has new commits since `fetch.ts` read it; review those commits first, then fetch again. Give the user the review's URL.
