# publish

```bash
node scripts/ship.ts publish <base> [--title <title> --body-file <file> [--attach '<file>#<alt text>']...]
```

It pushes, and opens the pull request when there is none.

## No pull request yet

1. Run each check the repository's `AGENTS.md`, `CLAUDE.md` or contributing guide says must pass before a pull request opens, unless it already passed at `HEAD`. A hook on `gh pr create` does not fire here.
2. Get the title and the body from the skill whose description says it writes a pull request body, a repository skill before a harness one. Run it in a subagent, on a mid-tier model when your harness lets you pick, and give it the user's request or the brief you were handed, `base`, and the path of any report about the change. When the branch changes something a running app shows, and without `--skip-qa`, tell it to take no screenshots: the `qa` phase takes them. With no such skill, write the body yourself, in `template` when it is set, for a reader who wasn't in this session.
3. Run `publish` with the title, the body file, and each image the body shows as an `--attach`. Then run any command the skill returned for its artifacts, which fills in their links, and check each fault it reported in the code as you would a review finding.

## A pull request is open

Run `publish <base>`. Then compare the description with `git diff origin/<base>...HEAD`. Where it no longer matches, have the same skill rewrite it and send it to the pull request, with the same word on screenshots when `qa` is still to come. Without one, run `publish` again with `--body-file`.
