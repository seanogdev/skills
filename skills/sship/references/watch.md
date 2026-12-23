# watch

Run `ship.ts watch`, with the arguments `next` takes, in the background, so the session stays free and you're notified when it exits. It prints the same JSON as `next` once there is something to do, which can take 3 hours. Run one per pull request, and stop an earlier one before you start another.

When you run as a subagent, wait for it inside your run instead: a subagent's run ends when it stops working, and nothing reaches it after that.

If it fails because of `gh`, tell the user and stop. Fix any other cause yourself and start it again.
