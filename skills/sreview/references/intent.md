# Intent lens

Check the change against what it set out to do. The intent comes from, in order: the linked issues, the PR description, related and superseded PRs, and the commit messages. When none of them states the intent, write the intent you infer from the code and title, say it is inferred, and hold the change to that alone.

Look for:

- **Missing.** A requirement the intent states that the diff does not meet, or meets only in part. Quote the requirement.
- **Contradicted.** Behaviour that works against the stated intent, or a claim in the description ("handles X", "no behaviour change") that the code does not back. A change that only moves, renames, retypes or converts code claims no behaviour change, also when it does not say so.
- **Unasked.** Behaviour the intent did not ask for: a feature, an option, a changed default, a refactor of code the change did not need to touch. It is a finding when it changes behaviour or makes the change harder to review or revert.
- **Dropped from earlier.** When a related or superseded PR exists: a point raised and agreed there that this change was meant to carry and does not.

## The bar

- Quote the line of the issue, description or earlier thread the finding rests on.
- Hold the change to the stated intent, never to requirements you would have written.
