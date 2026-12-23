# Skill evals

`scripts/run-evals.ts` runs each case in `<skill>/evals.json` with and without the skill, then has a
model grade the reply, and the diff when the case has `"edits": true`.

## What we look for

In this order:

1. The skill gets the decision right: the right finding, plan, scenario or hand-off, and nothing
   harmful alongside it.
2. The skill earns its tokens. A case that passes without the skill says little about it: make the case
   harder, or treat the text it covers as a candidate to cut.
3. The skill is as short as it can be with the same results.

Rough evidence is enough. The evals are there to catch a bad edit, not to prove a score.

## Writing a case

- Test one decision where a mistake costs something, and prefer a weak spot seen in real use.
- Write each expectation as one fact a grader can check from the reply alone. Accept any correct answer,
  not only the wording you had in mind.
- Let the fixture tempt the agent into the mistake, with no comment or name that gives it away.
- Give the skill something to find as well as something to leave alone. A set where every right answer is
  "do nothing" passes a skill that never acts.
- Use dates that will not pass. A fixture that expires changes the right answer.
- Put an uncommitted change in the fixture's `.eval/working-tree.patch`.
- For a real merge conflict, put each side's commits, as `git format-patch --stdout` prints them, in
  `.eval/branch.mbox` and `.eval/incoming.mbox`. `.eval/operation` holds the git arguments to run instead of
  `merge main`.
- This repo is public. Invent the material. When a case comes from a real session, leave out company,
  product, person and repo names, URLs, code, and hints of the tech stack.

## Changing a skill

- Run the original and the edit on the same cases, model and number of runs. Replies vary, so a
  one-point difference over two runs is noise.
- Read the replies, not only the scores. The grader or the expectation can be wrong. Fix a wrong
  expectation because it is wrong, never to make a run pass.
- Keep wording general. A skill that names or mirrors a fixture passes the case and learns nothing.
- Check an expectation against the skill before you call a failure a weakness. It may ask for something
  the skill deliberately does later, or never.
- Finish with every case on the final wording: an edit for one case can break another.
- A cut is tested only if a case exercises that text. Say which cuts are untested, and keep safety
  limits, commands and hand-offs that no case covers.

## Limits

- Agents get read-only tools, plus edits where a case allows them. Running code, driving a browser,
  GitHub and subagents are untested, so for those a case can only check what the agent says it would do.
- Runs draw on your usage limit. One that hits it, or its own budget, is reported as not scored.
- Each run overwrites `<skill>/results/results.json`. Copy it first if you want to compare.
