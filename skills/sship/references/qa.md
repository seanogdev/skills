# qa

Run `node scripts/ship.ts qa` first: it records that QA was decided, so the loop asks once. Then decide what the change needs from what it can alter for a person using the app. Read the diff and the code that uses what it touches, and count every behaviour the brief you were handed says only the browser can show.

- **Nothing a person sees or does**, such as a script, a test, docs or a server path no screen calls: no QA.
- **Only how one screen looks**: `sqa` takes one screenshot of that screen in each state the change affects, and drives nothing more.
- **Anything else**, or when you can't tell: `sqa` gets the screens and behaviours the change can reach. For shared code, such as a design-system component, a layout, routing or permissions, name three to five places that use it in different ways.

Run `sqa` in a subagent with a fresh context, in the background when your harness allows, and stop it when the user asks for more changes. When you are a subagent yourself and can't start one, run it here. Give it the checkout's absolute path and the pull request URL. Tell it to leave commits, pushes and the description to you, and to return the verdict and the path of its `report.md`, with its captioned screenshots beside it.

- **A scenario failed**: run `sfix` with the report as the feedback. When it changed code, commit and run `ship.ts qa --again`, so the loop comes back here once the fix is pushed. That run drives only the scenarios that failed and what the fix can reach. When the same scenario fails again, stop and ask the user.
- **None failed**: have the skill that wrote the body update it from the report and its screenshots, along with those of an earlier run for the scenarios this one didn't drive again, and send it to the pull request. A flaky or blocked scenario is not a pass: say so in the body, and name it in your report as something for the user to check.
