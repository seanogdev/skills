# ready, done, stop, park

**ready** with threads in `pr.unresolved`: the last comment on each is yours. Run `sfix` on the pull request once: it resolves the settled ones and leaves the questions open. Tell the user to run `/sship` again when a reviewer answers.

**park**: show the user the findings that keep coming back and ask how to proceed. To accept the change as it is, run `ship.ts review`, then `ship.ts review --clean`, and go back to the loop.

Then report:

- The pull request link, and its state: ready, merged, closed, checks still running at the deadline, or parked.
- What each review found and what happened to each finding, in the table that `sfix` gives.
- What QA the change needed and why, with the verdict and the report when it ran.
- Each phase after the first push: what changed and what you did, in one line each.
- An offer to do each of these that applies, for the user to accept in one word:
  - request a review from the code's owners, when nobody has been asked;
  - create a follow-up task for each workaround or temporary limit the change ships, naming what ends it, and for each point put off as out of scope;
  - report a fault that sits in someone else's code or service to its owner.
- What still needs their call: the last fixes, when `reason` says they have no clean review, a question no reviewer answered, with its link, a check that also fails on the base, or files you left out of a commit.
