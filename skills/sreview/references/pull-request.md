# Pull request target

With several PRs, run every phase once per PR and write one report each. A finding that spans them goes on the newest and names the other.

## Read the PR

Run `node scripts/fetch.ts <PR> > "$DIR/fetch.json"`. It returns the PR with its reviews, threads and comments, plus up to 15 PRs and issues it links to or is linked from, each with its own. It warns on stderr when it has left out older items or further links.

Work in a checkout of the PR's repo; when the current directory is not one, clone it into `$DIR` with `gh repo clone <repo> "$DIR/repo" -- --filter=blob:none`. Fetch both ends from the remote that points at the repo (`git remote -v`): `git fetch <remote> <baseOid> <headOid>`. Read the change as `git diff <baseOid>...<headOid>`, whole files as `git show <headOid>:<path>`, and search the head with `git grep [<options>] <pattern> <headOid>`. Leave the checkout on the branch you found it on.

On a re-review, `lastReview` is the user's newest review of the PR. Fetch its commit, then read what changed since: `git diff <lastReview.commit> <headOid>`, or `git range-diff <baseOid> <lastReview.commit> <headOid>` when the head was force-pushed past it. When the commit cannot be fetched, review the whole change and still account for every earlier point.

## Post the review

The review posts under the user's name, so write every comment in their voice.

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

The review comments without approving. When the user asks you to approve, add `--approve` to both commands, instead of running `gh pr review`, so an approval never covers commits nobody reviewed.
