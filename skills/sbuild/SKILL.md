---
name: sbuild
description: Build a change from an agreed plan, a ticket or a prompt, test-first, in small commits, then simplify it with ssimplify and ship it with sship. Use when the user replies go to a plan agreed with splan, or asks for sbuild.
license: MIT
argument-hint: '[ticket, issue or task link | what to build]'
metadata:
  credits:
    - skill: implement
      author: Matt Pocock
      url: 'https://github.com/mattpocock/skills/blob/main/skills/engineering/implement/SKILL.md'
---

Build the change, test-first, then hand it on: `ssimplify` cleans it up and `sship` takes it to a pull request. Load each with your harness's skill tool. If either is not installed, stop before you change any code and tell the user.

## 1. Settle the brief

The **brief** is what you build, from the first of these that exists:

1. A link or reference in `$ARGUMENTS` to a ticket, issue or task. Fetch it, with its parent spec when it has one, from its tracker, and tell the user its title. If you cannot tell which item it means, ask.
2. A plan agreed in this conversation, such as one from `splan`. Follow its decisions as written.
3. The prompt in `$ARGUMENTS`.

If you have none of these, ask the user what to build. Before you write code, list the **seams**: the public interfaces where the behaviour can be tested, such as a function, an endpoint or a component. Use the seams the plan names. The step is done when you can name every seam and the behaviour each one gains.

## 2. Build test-first

For each behaviour, run red, green, refactor at its seam:

- **Red**: write one test through the seam that states the behaviour, and watch it fail for the reason you expect.
- **Green**: write the least code that passes it.
- **Refactor**: tidy while the tests stay green.

Test behaviour through public interfaces, in the repo's existing test style, so a test survives a refactor. Where no seam can be tested, such as copy, config or markup, write the code and check it by running it.

Run the typecheck and the test file you are working in after each green. The step is done when every behaviour in the brief has a passing test or a check you ran, and the full suite, typecheck and lint pass, or fail only where they also fail on the base branch.

## 3. Commit

Commit to the current branch in small commits that each do one thing. If the current branch is the default branch, make a new branch first.

## 4. Simplify, then ship

Run each in a subagent with a fresh context when your harness has them, so the build's context does not ride along through every later turn. Give each subagent the absolute path of the checkout and the branch, since its working directory can reset between commands, and have it load the skill itself. Without subagents, run them here.

1. **`ssimplify`**: its subagent has none of this conversation, so the brief carries the history `ssimplify` asks for: each approach you tried and dropped, each workaround, each check you loosened and everything you deferred. It commits its fixes on top and returns its summary.
2. **`sship`**: it reviews, pushes, opens the pull request and works the feedback until only a person's review is left. The brief carries the brief from step 1, for the pull request body. It stops at `ready`, `done`, `stop` or `park`, or at a question only the user can answer, and returns its report. Put a question to the user, then send the answer back to the same subagent.

Report the brief you built from, each seam and its tests, what `ssimplify` changed, and `sship`'s report.
