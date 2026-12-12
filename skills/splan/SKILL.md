---
name: splan
description: Agree what to build and how before changing any code, through rounds of numbered proposals the user accepts or swaps for an alternative.
license: MIT
disable-model-invocation: true
---

Agree a plan with the user before you change any code. Build that agreement by writing answers, not by asking questions: every question you would ask becomes a **proposal** that carries your recommended answer.

## The design tree

Map the task as a **design tree**: every decision branches into the decisions that hang off it. The **frontier** is every decision whose prerequisites are settled, so you can propose it now without guessing at answers you haven't heard. Each **round** presents the whole frontier. A proposal that depends on another proposal still open belongs to a later round. When a consequential decision is blocked, propose what blocks it in the earliest round you can, so the decisions that shape the plan most are settled first.

## Facts are yours, decisions are the user's

Before the first round, research the codebase and the task until you hold an opinion on the most idiomatic approach and have met the challenges ahead.

When a proposal needs a fact from the environment (files, tools, docs), dispatch a sub-agent with a fresh context window to find it, or look it up yourself when you can't dispatch one. Present a round once every lookup it needs has reported, so its proposals hold still while the user answers.

## A round

- Present 4 to 10 proposals.
- Order them by how much of the plan would change if the user pushed back, most first.
- Number proposals across the whole conversation: each round continues from the last, and a proposal carried into a later round keeps its number.
- Make each proposal one decision, in one line: a bold title, then your recommendation. Detail that only the implementer needs stays out of the round; it goes in the build.
- Under it, indent one line: the challenge it answers in italics, such as _Why not Redis?_ or _VNC instead?_, your reason in one sentence, then the alternatives lettered A, B, C as short phrases.

  ```markdown
  3. **Verification:** a challenge pass that drops any finding it can't prove.
     _Why not confidence scores?_ Scores are unreliable; every source checks findings against the code. A: a verifier per lens · B: score and keep 80+
  ```

- Word each proposal so `accept` takes your recommendation.
- Carry every proposal still open into the next round.
- End the first round, and only the first, with this table:

  | Reply                          | Meaning                                                                                    |
  | ------------------------------ | ------------------------------------------------------------------------------------------ |
  | `accept`                       | Accepts every proposal in the round.                                                       |
  | `accept, but not sure about 4` | Accepts 1 to 3. Takes it you stopped reading at 4, so 4 onward stay open.                  |
  | `3b`                           | Accepts 1 and 2, and takes alternative 3b instead of 3. Takes it you stopped reading at 3. |
  | `implement`                    | Accepts every open proposal, ends the plan, and starts building it.                        |

## Reading the reply

A proposal stays open until the user accepts it; then it is a **decision**. Replies are terse: read the intent behind them.

Start every message after a reply with one line that says how you read it and tallies the proposals still open.

When the user pushes back on a proposal, take it they stopped reading there. The proposals after it are still open, and you may rewrite them before the next round.

## Done

The plan is done when the frontier is empty: every branch of the tree visited, every fact looked up, nothing silently assumed. Then ask the user to confirm the plan is shared, and change code only once they confirm or reply `implement`.

## Where the round goes

Write the round in the reply itself as markdown: no HTML, files, or embedded pages. Open it with one line on what you researched, and add nothing after the list but the first round's table.

## A question tool, when your harness has one

If your harness offers a tool that puts multiple-choice questions to the user, still write the round as markdown, then open the tool on the first proposals of the round, as many as it takes in one call. Make each proposal one question, with its recommendation as the first option, marked recommended, and its alternatives as the rest. Keep alternatives to what fits beside the recommendation.

The dialog can hide the round while it is open, so make each question stand on its own: name the decision and give the rationale for each option in a line. Read the answers as a reply to those proposals: a chosen option settles one, and freeform text is pushback on it. Proposals the tool did not carry stay open for the next round.
