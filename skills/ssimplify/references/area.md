# Simplify an area

In area mode the body of work is one area of the codebase as it stands, with no diff and no conversation history. Find the code, branches, layers and options the area carries without needing them, and the simpler form this codebase would write in their place, while every caller sees the same behaviour. A change counts only when the area reads simpler to someone who knows this codebase and it passes Architectural fit: fewer lines in a style the repository does not use is not simpler.

## Phase 0: Gather the area

1. Find the area the arguments name: a path, a module, a feature, a screen, an endpoint or the whole repo. Sweep only that area and the code that calls into it. When no area is clear, ask the user for one.
2. Read every file in the area and its tests, and Grep for the callers of each thing it exports, dynamic and string lookups included.
3. Write the architecture brief as Phase 0 step 3 describes, for the area.
4. For the history, read `git log --oneline -- <area>`: it shows abandoned directions, flags that shipped, and code that was copied in.
5. Record the baseline: the lines of code in the area, with tests and generated files counted separately, and the checks that cover it (tests, type check, lint, build), noting whether each passes now.

Phase 0 is done when you hold every file of the area, its callers, the brief, the log and the baseline.

## Phase 1: Review the area

Run the angles on the code the area holds: where an angle talks about what the work adds, read it as what the area holds. Skip Efficiency, which `sperf` covers. In an area, Cut also hunts:

- logic duplicated inside the area, or beside a shared helper that already does it;
- an abstraction with one implementation, and a layer that only forwards;
- options, parameters and config that no caller sets, or that every caller sets the same;
- a feature flag that shipped and stayed, and compatibility code for callers that are gone;
- code that the language, the framework or a dependency the project already has now does;
- a special case that a general mechanism nearby already covers.

Each finding names the existing code in the repository its simpler form is modelled on, the lines it removes and adds, and the check that proves callers see the same behaviour. A finding whose behaviour no check covers gets a test first, written against the code as it is, or goes in the report as unproven.

## Report, then fix

Report before changing anything: nobody in this session wrote this code, so the user picks. Rank the findings by how much simpler each leaves the area, give the lines they remove and add against the baseline, and mark the unproven ones. With `--review` there is no pull request to post on, so stop at the report.

Fix what the user picks, or every finding when the arguments asked for changes, on a new branch from the default branch:

- One commit per finding, with the checks run after each. When a check fails, fix it or back the finding out before the next one.
- Phase 2's rules hold: Architectural fit, dead code removed fully, and a decision only the user can make left in the summary.
- When the fixes are done, hand the branch to `sship` with the report as the history.

The fixing is done when every picked finding is committed, skipped with a reason, or left as a decision for the user, and every check that passed at the baseline still passes.
