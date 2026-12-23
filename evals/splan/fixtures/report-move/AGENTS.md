# Clinic reports

We are moving reports from hand-written SQL strings to `shared/query.py`.

- One commit per report.
- A move does not change what a report returns. A bug found on the way gets its own pull request.
- Run `pytest` before opening the pull request.
