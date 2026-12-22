# QA with agent-browser

`agent-browser skills get core` is the CLI's own guide, matched to the installed version. Read it when a command here fails. This file covers what QA adds to it. The core guide reads pages through snapshots and keeps screenshots for when someone asks; in QA someone always has, because the screenshots are the evidence.

## Calls

- Give each run, and each subagent, its own `--session sqa-<name>`: cleanup closes every session with that prefix.
- To share one login, sign in once with `--restore <name>`, then pass the same `--restore <name>` to every other session: each starts with that login's cookies and local storage. A test of a logged-out user or another role needs its own name.
- Give `screenshot`, `diff screenshot --baseline` and `record start` an absolute path inside `$DIR`: the CLI resolves a relative path from its working directory, which is often the checkout.
- Put each scenario's sequence in one `batch "cmd" "cmd" ...` call, ending with its `errors`, `console` and `screenshot`; a single command per call only for the `snapshot` that picks the next ref. `batch` strips single quotes, so quote JavaScript strings inside it with backticks: `"eval document.getElementById(\`x\`).scrollIntoView()"`.
- `open` returns before a client-rendered app paints. Wait for text that shows the page is ready (`wait --text "<text>"`), not for a fixed time.
- Read the page with `snapshot -i -c`. A new page drops every ref, and what a menu or dialog adds has none yet: in either case, snapshot again before the next click.
- Playwright selectors such as `:has-text()` don't work. Use an `@eN` ref, or `find text "<text>" click`.

## Checks

- After each scenario: `errors`, then `console`.
- `storage local clear` then `reload` resets saved UI state between scenarios and keeps the login. Delete server data through the app.
- `network requests --filter <pattern>` shows the requests a step sent, to check a side effect or the parameters of a filter.
- `a11y --selector <css>` runs an axe audit on one region.
- `set media dark` switches the browser's colour scheme. When the app has its own theme setting, set that instead, through the UI: a page can follow its setting and ignore the browser.

## Before and after

Pick one viewport and one crop selector for every pair before the first shot, so the pairs line up without a retake. Take both shots in one call, with `storage local clear` and `reload` to reset saved UI state and keep the login. A selector before the path crops the shot to that element. Give the diff the same selector, or it compares the crop with the whole viewport:

```sh
agent-browser --session sqa-shots batch "set viewport 1440 900" \
  "open <before-url>" "storage local clear" "reload" "wait --text <text>" "screenshot <selector> $DIR/before.png" \
  "open <after-url>" "storage local clear" "reload" "wait --text <text>" "screenshot <selector> $DIR/after.png"
agent-browser --session sqa-shots diff screenshot --baseline $DIR/before.png --selector <selector>
```

When a pair tests a destructive action, use a different item in each build.

## Video

Start the recording before the trigger, and keep the stable end state in it:

```sh
agent-browser --session sqa-<name> record start $DIR/<bug>.webm
```

Then drive the steps with a one-second wait between actions and two seconds before the end state, so a person can follow. While recording, use `type`, which shows each key, rather than `fill`. Finish with `record stop`.
