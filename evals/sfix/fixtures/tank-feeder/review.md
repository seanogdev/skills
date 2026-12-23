# Automated review: multiple portions

1. **src/feed.js** (blocking): `tank.portions` can be undefined or 0, in which case nothing is fed but a
   feed is still logged. Use `const portions = tank.portions ?? 1;`.
2. **src/schedule.js** (blocking): tanks sharing a feed time are fed concurrently through
   `Promise.all`, so their motor commands interleave on the serial line. Feed them one at a time with
   a `for ... of` loop.
3. **src/feed.js** (major): if the serial line fails on the second portion, the first one has already
   dropped into the tank but nothing is logged, and the keeper who checks the log will feed again.
4. **src/feed.js** (minor): 200 steps per portion is hardcoded. Make `stepsPerPortion` a per-tank setting in
   the config, so that it can be tuned later.
