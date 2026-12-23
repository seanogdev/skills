---
name: sbuild
description: Build a change from an agreed plan, a ticket or a prompt, test-first, simplify it, commit it in small commits, then ship it with sship, which reviews it first. Use when the user replies go to a plan agreed with splan, or asks for sbuild.
license: MIT
argument-hint: '[ticket, issue or task link | what to build]'
metadata:
  credits:
    - skill: implement
      author: Matt Pocock
      url: 'https://github.com/mattpocock/skills/blob/main/skills/engineering/implement/SKILL.md'
---

Build the change, test-first, simplify it with `ssimplify`, then hand it to `sship`, which reviews it and takes it to a pull request. Load each with your harness's skill tool. If either isn't installed, stop before changing any code and tell the user.

## 1. Settle the brief

The **brief** is what you build, from the first of these that exists:

1. A link or reference in `$ARGUMENTS` to a ticket, issue or task. Fetch it from its tracker, along with its parent spec if it has one, and tell the user its title. If you can't tell which item it means, ask.
2. A plan agreed in this conversation, such as one from `splan`. Follow its decisions as written.
3. The prompt in `$ARGUMENTS`.

If none of these exists, ask the user what to build. Before writing code, list the **seams**: the public interfaces where the behaviour can be tested, such as a function, an endpoint or a component. Use the seams the plan names. The step is done when you can name every seam and the behaviour each one gains.

## 2. Build test-first

For each behaviour, run red, green, refactor at its seam:

- **Red**: write one test through the seam that states the behaviour, and watch it fail for the reason you expect.
- **Green**: write the least code that passes it.
- **Refactor**: tidy while the tests stay green.

Test behaviour through public interfaces, in the repo's existing test style, so a test survives a refactor. Where the repo has no tests for that kind of code, don't set up test infrastructure. There, and where no seam can be tested, such as copy, config or markup, write the code and check it with the build or the command that uses it. Leave browser QA of the finished change to `sship`, which runs what the change needs once the pull request is open, so the pull request doesn't wait for it. Open the browser here only when your next edit depends on what it shows, such as reproducing a bug.

Run the typecheck and the test file you are working in after each green. Leave the work uncommitted until step 4. The step is done when every behaviour in the brief has a passing test, a check you ran, or a note that only the browser can show it, and the full suite, typecheck and lint pass, or fail only where they also fail on the base branch.

## 3. Simplify

Run `ssimplify` here, on the uncommitted work, because this conversation holds the history of that work: each approach you tried and dropped, each workaround, each check you loosened and everything you deferred. Tell it the suite, typecheck and lint pass on the working tree, naming any failures the base branch also has, so it skips its first run of them. Running it before the commits folds its fixes into them, and `sship`'s review reads the simplified change. The step is done when `ssimplify` gives its summary and the checks still pass, apart from those same failures.

## 4. Commit

Commit to the current branch in small commits that each do one thing. If that's the default branch, create a new branch first.

## 5. Ship

Run `sship` in a subagent with a fresh context when your harness has one, so the build's context doesn't ride along through every later turn; without one, run it here. Give the subagent the absolute path of the checkout and the branch, since its working directory can reset between commands, and have it load `sship` itself. The subagent sees none of this conversation, so pass it the brief from step 1, for the pull request body, and list the behaviours only the browser can show, so its QA covers them. Tell it that `ssimplify` already ran and which checks passed at `HEAD`, so `sship` doesn't repeat them. It stops at `ready`, `done`, `stop` or `park`, or at a question only the user can answer, and returns its report. If it returns a question, put it to the user, then send the answer back to the same subagent.

Report the brief you built from, each seam and its tests, `ssimplify`'s summary, and `sship`'s report.
