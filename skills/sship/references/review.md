# review

```bash
node scripts/ship.ts review [base]
```

It prints the `range` to review. The first review has `rounds` 0 and `since` `null`.

## First review: simplify

Run `ssimplify` before the first review, unless the skill that handed over the work already ran it. Give it `range`, and the commit at which the checks last passed when you know it. Commit its fixes and run `ship.ts review` again, so `range` includes them.

## Review

Run `sreview` in a subagent with a fresh context, so the reviewer is not the one who wrote the change. Without subagents, read `sreview` again and run it yourself as a separate pass. The brief holds:

- The diff to review, and nothing else: `git diff <range>`, with a `':!<path>'` pathspec for each lockfile and generated file.
- The user's request, ticket or agreed plan as written, as the source of the intent.
- The path of a **brief file** in a folder from `mktemp -d`, empty on the first review and passed on to each later one.
- After a merge of the base: a conflict marker the diff removes is the author's resolution of a conflict.
- Each finding `sfix` declined in an earlier round, with its reason and evidence, as a settled point: raise it again only with new evidence.
- On a later review: run only the behaviour lens, since it reviews fixes, not the design.
- Report without posting, and leave the worktree on its branch.

Leave out how the work was built and why: no history, no account of a choice or of a finding you fixed, no claim that something was checked or works. It would lead the reviewer.

## Record the result

A round is clean when nothing is blocking and every suggestion is a nit (wording, naming, or a style point that no written rule asks for) or pre-existing.

- **Clean**: fix and commit the nits that improve the change, and decline the rest with a reason in your report. Then run `ship.ts review --clean`, adding `--nits` when nit fixes are all you committed since the review.
- **Not clean**: run `ship.ts review --found <n>` first, with `n` the number of defects. Then take the defects and the nits through `sfix` as findings already in the session.
