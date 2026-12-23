# Review only

Post the findings on the PR for its author to fix. The target must be a PR: pass the PR itself to `work.ts`, not its branch.

1. Dedupe the findings and check each against Architectural fit. Drop the ones Phase 2 would skip.
2. Show the user a draft: one comment per finding, anchored on a line the PR's diff touches, giving the cost and the fix and naming the existing code the fix is modelled on. A finding with no such line goes in the review body. Write in the user's voice, since the review posts under their name, and in the comment format the repo asks for when its docs or PR template name one. Add a `suggestion` block only when it replaces exactly the anchored lines and resolves the finding.
3. Only once the user approves, write the draft to `$DIR/draft.json` as `{ "body": "...", "comments": [{ "path": "src/a.ts", "line": 42, "startLine": 40, "body": "..." }] }`, with `startLine` only for a range, and `"side": "LEFT"` only for a removed line. Run `node scripts/post.ts --dry-run "$DIR/work.json" < "$DIR/draft.json"` and read what it prints: comments on lines outside the diff move into the body. Then post with `node scripts/post.ts "$DIR/work.json" < "$DIR/draft.json"`. It refuses when the PR has new commits since `work.ts` read it; review those first, then run `work.ts` again. Give the user the review's URL.
