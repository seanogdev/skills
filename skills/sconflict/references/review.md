# Review a conflict resolution

Review how a branch update resolved its merge conflicts. Report findings only, and don't change any files.

Read the resolution with the commands you were given:

- After a merge, `git show --remerge-diff` shows how the resolution differs from git's own conflicted result. `git log -p` shows the fixup commits after it.
- After a rebase, `git range-diff` shows how each replayed commit changed.
- After anything else, such as a cherry-pick, `git log -p` shows each new commit.

Check each of these:

1. **Lost change.** A change from either side that the result no longer contains. Compare each side's diff from the merge base with the result.
2. **Wrong side.** A hunk that kept one side's version where the other side's change was the later or more correct one.
3. **Double change.** Code that both sides added in different forms, now present twice.
4. **Semantic conflict.** A call, import or type use that refers to something the other side renamed, moved, removed or changed.
5. **Stray text.** A conflict marker, a debug line, or an unrelated edit made during the resolution.
6. **Tests.** A test that one side added or changed and the result drops, skips or weakens.

For each finding give the file and line, what is wrong, the evidence, and the fix you suggest. Read the code at that line before you report it. Report "no findings" if there are none.
