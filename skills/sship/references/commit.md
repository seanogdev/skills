# branch, commit, pull

**branch**: make a new branch for the change. When `HEAD` is detached, a subagent has probably checked out a commit here: switch back to the branch instead, and bring along any commit made since.

**commit**: commit the work of this change in small commits that each do one thing, staging each file by its path. Leave out build output, logs and large binaries the repository doesn't already track. Move any scratch file this session made out of the worktree. Ask the user about each other file you leave out: they commit, stash or delete it, since `next` asks for a commit while one without a `hold` is there.

**pull**: run `git pull --no-rebase`.
