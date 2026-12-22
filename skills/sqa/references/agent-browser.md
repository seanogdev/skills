# QA with agent-browser

`agent-browser skills get core` is the CLI's own guide, matched to the installed version. Read it when a command here fails. This file covers what QA adds to it. The core guide reads pages through snapshots and keeps screenshots for when someone asks; in QA someone always has, because the screenshots are the evidence.

## Calls

- Pick one `<run>` id for the whole run, in letters and digits only: a short name for the target plus a few random characters, such as `cart4f2a`. Name every session `sqa-<run>-<group>`, because cleanup closes by that id and other runs can be open at the same time. A subagent uses the session name its brief gives. Write `agent-browser --session <name>` out in each call: zsh runs a variable holding it as one word.
- To share one login, sign in once with `--restore <name>`, then pass the same `--restore <name>` to every other session: each starts with that login's cookies and local storage. A test of a logged-out user or another role needs its own name.
- Give `screenshot`, `diff screenshot --baseline` and `record start` an absolute path inside `$DIR`: the CLI resolves a relative path from its working directory, which is often the checkout.
- Put each scenario's sequence in one `batch "cmd" "cmd" ...` call, ending with its `errors`, `console` and `screenshot`; a single command per call only for the `snapshot` that picks the next ref.
- `batch` splits each command into words and strips single quotes, double quotes and backslashes. Quote every value with a space, or only its first word counts: `"find text \"Add item\" click"`, `"wait --text \"All orders\""`. Quote JavaScript strings with escaped backticks, since the shell runs what sits between bare ones: ``"eval document.getElementById(\`x\`).scrollIntoView()"``. For a script or selector with quotes or a regex of its own, pipe the commands as JSON, where nothing is stripped:

  ```sh
  agent-browser --session <name> batch <<'EOF'
  [["eval", "document.querySelector('[aria-label=\"Add item\"]').innerText.replace(/\\s+/g, ' ')"], ["errors"]]
  EOF
  ```

- Scripts on one page share their top level, so a second `const x` fails: wrap each in `(() => { ... })()`.
- `open` returns before a client-rendered app paints. Wait for what shows the page is ready, with `wait --text`, `wait <selector>` or `wait --fn`, and after a sign-in with `wait --url <pattern>`: a fixed wait costs its full length on every call, and still misses a slow page.
- Web fonts can load after the text shows and shift the layout. Before you measure a layout or take a shot to compare, wait for them: ``"wait --fn \"document.fonts.status === \`loaded\`\""``.
- Read the page with `snapshot -i -c`, not with a throwaway screenshot: every image you view stays in the context. A new page drops every ref, and what a menu or dialog adds has none yet: in either case, snapshot again before the next click.
- Playwright selectors such as `:has-text()` don't work. Use an `@eN` ref, or `find text "<text>" click`.
- `covered by` on a combobox or another composite field means the ref is the inner input. Click the `clickable` element the snapshot shows just above it.

## Checks

- After each scenario: `errors`, then `console`.
- `storage local clear` then `reload` resets saved UI state between scenarios and keeps a login held in cookies, but not one held in local storage. Delete server data through the app.
- `network requests --filter <pattern>` shows the requests a step sent, to check a side effect or the parameters of a filter.
- `a11y --selector <css>` runs an axe audit on one region.
- `set media dark` switches the browser's colour scheme. When the app has its own theme setting, set that instead, through the UI: a page can follow its setting and ignore the browser.

## Before and after

Pick one viewport and one crop selector for every pair before the first shot, so the pairs line up without a retake. Take both shots in one call, with `storage local clear` and `reload` to reset saved UI state and keep a login held in cookies. A selector before the path crops the shot to that element. Give the diff the same selector, or it compares the crop with the whole viewport:

```sh
agent-browser --session sqa-<run>-shots batch "set viewport 1440 900" \
  "open <before-url>" "storage local clear" "reload" "wait --text \"<text>\"" "screenshot <selector> $DIR/before.png" \
  "open <after-url>" "storage local clear" "reload" "wait --text \"<text>\"" "screenshot <selector> $DIR/after.png"
agent-browser --session sqa-<run>-shots diff screenshot --baseline $DIR/before.png --selector <selector>
```

To compare two shots you already saved, without an image library, run this in a session you aren't driving, since it navigates: `diff url file://$DIR/before.png file://$DIR/after.png --screenshot`. Read the pixel count.

When a pair tests a destructive action, use a different item in each build.

## Video

Start the recording before the trigger, and keep the stable end state in it:

```sh
agent-browser --session sqa-<run>-<group> record start $DIR/<bug>.webm
```

Then drive the steps with a one-second wait between actions and two seconds before the end state, so a person can follow. While recording, use `type`, which shows each key, rather than `fill`. Finish with `record stop`.
