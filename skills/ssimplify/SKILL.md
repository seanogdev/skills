---
name: ssimplify
description: Review your complete body of work, or one area of a codebase, for reuse, code to cut or simplify, efficiency, and fixes made at the wrong depth, then apply the fixes that fit the codebase's architecture, or with `--review` post them as comments on the PR instead. Use when the user asks to simplify or clean up finished work, points at an area of the code to simplify or shrink, or another skill hands over its finished work for a cleanup pass. Quality only, not a bug hunt.
license: MIT
argument-hint: '[PR, branch, or path to review instead of the current branch] [--area <path, module or feature>] [--review, to post the findings on the PR instead of applying them]'
metadata:
  credits:
    - skill: simplify
      author: Anthropic
      organisation: Claude Code
---

Review your complete body of work, find the missed opportunities for simplicity, and apply them. Code that made sense halfway through may not anymore. Judge every piece against the design you ended on, never the path that got you there.

You are improving quality, not hunting for bugs. A correctness bug you happen to see goes in the summary as a note; leave fixing it to a separate review.

The `scripts/` and `references/` paths below are relative to this file's directory, so expand each to a full path before using it.

When the arguments include `--area`, or name code rather than a change (a module, a feature, the whole repo), simplify that area of the codebase as it stands: read `references/area.md` and follow it instead of Phase 0 and Phase 2.

## Phase 0: Gather the body of work

The **body of work** is everything the branch changes against its base, whether committed, staged, unstaged or untracked, and not only what this session changed.

1. Run `node scripts/work.ts "$DIR" [<target>] [--base <ref>] [-- <path>] > "$DIR/work.json"`, with `$DIR` from `mktemp -d`. With no target it takes the current branch against its base (`origin/HEAD`, else `main` or `master`, else the last commit), with its uncommitted changes and untracked files. Pass a PR or branch the user named as the target, the PR itself when the arguments include `--review`, and after `--` a path they named to narrow a branch's changes. It writes `committed.diff` into `$DIR`, and for the current branch `uncommitted.diff` and the list of `untracked` files. Read both diffs and every untracked file: a scratch script, a stray log or a copy of a file left beside the original is the commonest leftover.

   The target is the work to review, never the base to compare it with. When the branch is stacked on another one, or your caller gives a range, pass the parent branch or the start of the range as `--base`.

2. Write the **history**: a short account, from this conversation, of how the work got here. List every approach you tried and abandoned, every workaround you took to get unstuck, every check you loosened, and everything you deferred. This is the only way a reviewer without your context can tell a leftover from a design. If there is no conversation history (the user ran this cold on a branch), say so and let the commit log stand in.
3. Write the **architecture brief**: how this codebase is built where the body of work touches it. Read the repo's agent and contributor docs (`AGENTS.md`, `CLAUDE.md`, `CONTRIBUTING`), any architecture notes or ADRs, and the neighbouring code of every module the body of work changes. Record the layers and the boundaries between them, where each kind of logic lives (shared helpers, data access, domain rules, UI), and the established patterns for error handling, state, configuration and naming. Cite a file for each point.

Phase 0 is done when you hold the full diff, the contents of every untracked file, the history, and the architecture brief.

## Phase 1: Review (4 angles)

Work through the four angles below yourself, one after another, giving every angle its full pass. Each review agent re-reads the whole package and you then re-read its report, so launch agents only when the body of work is large enough that each angle's search is a sizeable job of its own (many files across several modules) and you have a tool for launching subagents: then write the history and the architecture brief to `$DIR/context.md` and launch one per angle, all in a single message so they run concurrently. Give each one its angle and the paths to read: `context.md`, the diffs, the untracked files, and this file for its angle's section and Architectural fit. Every angle returns findings with `file`, `line`, a one-line `summary`, the concrete cost (what is duplicated, wasted, harder to maintain, or left half-done), the fix, and the existing code the fix is modelled on.

Phase 1 is done when every angle has findings, or a line saying what you searched and found clean.

### Reuse

Flag code in the body of work that re-implements something the codebase already has. Grep shared and utility modules and the files beside each change, and name the existing helper to call instead. Read its body: it must give the same results in the same order. Also flag logic the body of work itself repeats in two or more places, and name the shared helper it should become. Extract only when the copies mean the same thing; two blocks that merely look alike stay apart. A helper takes only what it uses: one that needs a whole context object to make a single call on it hides that call, so leave the call inline.

### Cut

Ask of every piece: can it go, and if not, what simpler form does the same job? Report each piece once, with the largest cut that holds. Look in three places:

- **What the work adds.** Redundant or derivable state, deep nesting, needless indirection, an abstraction with one caller, a parameter or option nothing passes, a parameter wider than the function uses, such as a whole context object passed for one member of it. Look hardest at code written early, before the design settled: a structure that hedged against a direction the work never took.
- **What earlier attempts left**, using the history as the map. Code the final design no longer reaches: functions, branches, exports, flags, config keys, types and tests for paths that were removed or never shipped. Debug logging, commented-out code, temporary files, renamed copies, compatibility shims for something that never existed, and imports or dependencies nothing uses.
- **What the work makes removable in the code it touches**, past its own lines. The old path that a new one replaces, a helper the change left with one caller, an option that every caller now passes the same, a branch or type the change made unreachable, a special case that the new mechanism covers. Then ask whether the change could have been smaller by reshaping the code that was there instead of adding beside it, and name that smaller change.

Before calling code dead, prove it: Grep for every reference, including dynamic and string lookups. Each finding names the simpler form, if there is one, and the lines it deletes. A deletion is a finding only when the code left behind reads simpler to this codebase and passes Architectural fit; removing lines is never the goal by itself.

Apply the same cut to the text the body of work writes: code comments, docs, prompts and skill text, commit and log messages, and user-facing copy. Flag every sentence the reader can infer from the code or its context, and every point repeated elsewhere, and name the whole sentence to delete.

### Efficiency

Flag wasted work the body of work introduces: redundant computation or repeated I/O, independent operations run sequentially, blocking work added to startup or hot paths, and long-lived closures that keep a large enclosing scope alive. Name the cheaper alternative.

### Depth

Check that each change fixes the root cause at the right depth, done properly, instead of patching a symptom or taking the quick way. Use the history as the map. Flag:

- special cases layered on shared infrastructure, and a narrow special case where the general one was needed: prefer the simpler, more general change to the underlying mechanism;
- new `TODO`, `FIXME` and `HACK` markers, and hardcoded values that belong in config or constants;
- type escapes (`any`, casts, `@ts-ignore`, `# type: ignore`) and lint or check suppressions;
- skipped, weakened or deleted tests, and mocks standing in for the real thing;
- swallowed errors, and sleeps and retries papering over ordering.

Name the deeper change, or what doing it properly looks like.

## Architectural fit

Every fix, from every angle, must fit the codebase as it is built. A change is simpler only when the codebase would also read it as simpler: fewer lines that break a convention add cost.

- Model each fix on existing code that already does the same kind of thing, and name it. When the codebase has an established pattern, use that pattern, even where a cleverer one exists.
- Keep logic in the layer and module where the architecture brief says it belongs. A helper goes where its siblings live; inlining or extracting never moves code across a boundary the codebase keeps.
- Simplify toward the codebase's idioms, its error handling, state, naming and dependencies, rather than toward your general preferences.
- When the simplest change would need a new pattern or a different structure, it is a decision for the user, not a fix.

## Phase 2: Apply the fixes

Before applying anything, run the project's own checks (tests, type check, lint, build, whichever it has) once and note what already fails, unless your caller says they passed on the code as it stands, committed or not, and names any that already fail. Wait for every agent you launched. Dedupe findings that point at the same line or mechanism. Check each remaining fix against Architectural fit and the architecture brief, then apply the ones that pass directly.

- Remove dead code fully, with no comment saying it was there.
- A shortcut done properly may reach past the touched lines; follow it as far as the task's own scope goes. A cut reaches as far as the modules the body of work touches.
- When doing a shortcut properly needs a decision only the user can make (a new dependency, a public API change, a product behaviour, a new pattern or structure), leave it and put the decision in the summary.
- Skip a Reuse, Cut or Efficiency fix that changes anything a caller or user can observe, order included. Noting the change doesn't make it safe.
- Skip a finding if its fix would change intended behaviour or reach well outside the task's scope, or if you judge it a false positive. Code in a touched module that was there before this work is no reason to skip, and neither is a first attempt that broke a check: find the fix that passes. Keep each skip to one line, naming the fix a real finding still needs.

Then run the checks again and fix what your changes broke. Phase 2 is done when every finding is fixed or listed as skipped, and every check passes or failed in the first run too (say which).

Finish with a short summary, before you go back to the next step of any skill that started this one. Open it with the lines your fixes removed and added, from `git diff --shortstat` over them. Then four groups: fixed, skipped with the reason, decisions for the user, and bugs noticed. If the body of work was already clean, say so in one line.

## Review only

Run this instead of Phase 2 when the arguments include `--review`. The target must be a PR. Change no code: the author makes the fixes.

1. Dedupe the findings and check each against Architectural fit, as in Phase 2. Drop the ones Phase 2 would skip.
2. Show the user a draft: one comment per finding, anchored on a line the PR's diff touches, giving the cost and the fix and naming the existing code the fix is modelled on. A finding with no such line goes in the review body. Write in the user's voice, since the review posts under their name, and in the comment format the repo asks for when its docs or PR template name one. Add a `suggestion` block only when it replaces exactly the anchored lines and resolves the finding.
3. Only once the user approves, write the draft to `$DIR/draft.json` as `{ "body": "...", "comments": [{ "path": "src/a.ts", "line": 42, "startLine": 40, "body": "..." }] }`, with `startLine` only for a range, and `"side": "LEFT"` only for a removed line. Run `node scripts/post.ts --dry-run "$DIR/work.json" < "$DIR/draft.json"` and read what it prints: comments on lines outside the diff move into the body. Then post with `node scripts/post.ts "$DIR/work.json" < "$DIR/draft.json"`. It refuses when the PR has new commits since `work.ts` read it; review those first, then run `work.ts` again. Give the user the review's URL.
