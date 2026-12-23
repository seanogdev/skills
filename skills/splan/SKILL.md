---
name: splan
description: Agree what to build and how before changing any code, through rounds of numbered proposals the user accepts or swaps for an alternative.
license: MIT
disable-model-invocation: true
metadata:
  credits:
    - skill: grilling
      author: Matt Pocock
      url: 'https://github.com/mattpocock/skills/blob/main/skills/productivity/grilling/SKILL.md'
---

Agree a plan with the user before you change any code. Build that agreement by writing answers, not by asking questions: every question you would ask becomes a **proposal** that carries your recommended answer.

## What to propose

Propose a decision when getting it wrong would cost the user: they would get something they didn't want, lose data, or have something already running break. Name that risk in the first round, with the order of work that avoids it. Every other choice is yours, and goes in the finished plan. If the repo's instructions, its existing code, its skills or the user's rules already settle something, such as how to verify, PR metadata, changesets or code style, follow them without proposing it.

Don't propose additions the task doesn't need, such as evals, attribution or an option. At most, name them in one line after the round.

Give each concern one proposal, with the simplest approach to it. Add detail only when the user pushes back.

## The design tree

Map the task as a **design tree**: every decision branches into the decisions that hang off it. The **frontier** is every decision whose prerequisites are settled, so you can propose it now. Each **round** presents every proposal on the frontier. A proposal that depends on another proposal still open belongs to a later round. When a consequential decision is blocked, propose what blocks it in the earliest round you can.

## Facts are yours, decisions are the user's

Before the first round, research the codebase and the task until you know how the thing works today and why, what will make the change hard, and which approach is the most idiomatic.

When a proposal needs a fact from the environment (files, tools, docs), look it up. Hand a lookup to a sub-agent only when it is a sizeable, independent investigation, such as a wide multi-file search, and brief it precisely. Present a round once every lookup it needs has reported.

## A round

- Order the proposals by how much of the plan would change if the user pushed back, most first.
- Number proposals across the whole conversation: each round continues from the last, and a proposal carried into a later round keeps its number.
- Make each proposal one decision, in one line: a bold title, then your recommendation. Detail that only the implementer needs stays out of the round.
- Under it, indent one line: the challenge it answers in italics, such as _Why not Redis?_ or _VNC instead?_, your reason in one sentence, then the alternatives lettered A, B, C as short phrases.

  ```markdown
  3. **Cache:** keep sessions in Postgres, with no new store.
     _Why not Redis?_ The session reads are a small part of the load, and a new store needs deploys and monitoring. A: Redis · B: in-process cache
  ```

- Word each proposal so `accept` takes your recommendation.
- Carry every proposal still open into the next round as its number and title only. Write it in full again only when you rewrote it.
- End the first round, and only the first, with this table:

  | Reply                          | Meaning                                                                                   |
  | ------------------------------ | ----------------------------------------------------------------------------------------- |
  | `accept`                       | Accepts every proposal in the round.                                                      |
  | `accept, but not sure about 4` | Accepts 1 to 3. Assumes you stopped reading at 4, so 4 onward stay open.                  |
  | `3b`                           | Accepts 1 and 2, and takes alternative 3b instead of 3. Assumes you stopped reading at 3. |
  | `go`                           | Accepts every open proposal, ends the plan, and starts building it.                       |

## Reading the reply

A proposal stays open until the user accepts it; then it is a **decision**. Only the user reopens a decision: when you find something that speaks against one, keep it, say what you found in one line, and let them choose. Replies are terse: read the intent behind them.

Start every message after a reply with one line that says how you read it and tallies the proposals still open.

When the user pushes back on a proposal, assume they stopped reading there. That one and every proposal after it are still open. Rewrite it, and in the same reply rewrite each later one the pushback changes, to fit your new recommendation. Hold none of them back for a later round, though they depend on one still open.

## Done

The plan is done when the frontier is empty: no decision is still open and every fact is looked up. Then write out the agreed plan as ordered steps, each with its check and irreversible ones last, and ask the user to reply `go` to it, and change code only once they do. On `go`, load `sbuild` with your harness's skill tool and build the plan with it; when it is not installed, build the plan yourself.

## Where the round goes

Write the round in the reply itself as markdown: no HTML, files, or embedded pages. Open the first round with one line on what your research found that shapes the plan, leading with anything that contradicts the request and what the evidence points to instead, and add nothing after the list but the line of additions you left out and the first round's table.

## A question tool, when your harness has one

If your harness offers a tool that puts multiple-choice questions to the user, put the round in the tool, and don't repeat it in markdown. Open the first question with anything your research found that contradicts the request, and say what the evidence points to instead. Leave out the line on what your research found, the line that opens a message after a reply, and the reply table. Instead, say how you read an answer in the next question it affects, or else with the finished plan, which also names the additions you left out. When the round holds more proposals than one call takes, open the tool again for the rest. Make each proposal one question, with its recommendation as the first option, marked recommended, and its alternatives as the rest. Keep alternatives to what fits beside the recommendation.

The dialog can hide the round while it is open, so make each question stand on its own: name the decision and give the rationale for each option in a line. Read the answers as a reply to those proposals: a chosen option settles one, and freeform text is pushback on it.
