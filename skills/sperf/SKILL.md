---
name: sperf
description: Hunt for performance wins in one area of a codebase, for lower latency, less memory, higher throughput, faster load or startup, or better perceived speed. Use when the user wants to speed up, slim down, or scale some code, asks why it is slow, or points at a hot path, slow screen, slow endpoint, slow query, or slow job. Not for readability refactors, bug hunts, or general code review.
license: MIT
argument-hint: '[path, module or feature] [goal: latency | memory | throughput | load | perceived]'
---

Find where one area of a codebase does more work than it has to, then say what each win is worth, what it costs, and how to prove it.

Keep four facts in mind:

- The largest wins remove work rather than making it faster.
- The cost usually hides in an innocent-looking abstraction.
- Memory access and per-item overhead are usually the limit, not arithmetic.
- Slow code often stays slow because nobody measured it, and a folk explanation ("it's a big app", "the language is slow") stands in for a measurement.

Paths in this skill are relative to the directory that holds this file. Expand them to full paths before you use them.

## 1. Set the scope, the goal, and the mode

The user's arguments, which can name an area, a goal, or both: `$ARGUMENTS`.

Find the area: a path, a module, an endpoint, a screen, a job. Sweep only that area, not the whole codebase.

Find the goal. Each goal has its own metric:

| Goal       | Metric                                                   | Also watch                           |
| ---------- | -------------------------------------------------------- | ------------------------------------ |
| Latency    | Time for one operation, at p50 and p99                   | The tail, not the mean               |
| Throughput | Items per second at saturation                           | CPU use, and cores that stay idle    |
| Memory     | Bytes per item × item count, peak RSS, allocation count  | GC pauses, fragmentation             |
| Load       | Time from start to first useful output, cold and warm    | Work done at start that can wait     |
| Perceived  | Time until the user can act, and input-to-feedback delay | Anything that blocks the main action |

If the user gave no goal, infer it from the code and tell them which one you chose. A request handler means latency, a batch job throughput, a cache or long-lived process memory, a CLI or app start load, and a UI perceived speed.

Find the target, if one exists: a budget, an SLO, or the number in the complaint. It tells you when to stop.

Find the mode. By default, report the findings, then offer to fix them. Use fix mode when the user asked for changes.

If the code "got slower", it's a regression, and the old number is the target. Get a known-good version, bisect the commits with a timing harness, then sweep the change the bisect finds. If nothing runs, read the diff between the two versions instead. If the bisect finds no commit, compare the workload, config, and dependencies then and now.

Ask the user, in one message, only for what the repo can't tell you: the area if none is clear, the real N, a known-good version for a regression, and permission for a load test or a bisect.

## 2. Model the workload

Learn the shape of the work before you look for problems:

- **Size.** How many items, how large, and how the count grows. Use real data, not the test fixture. A user with 44,000 files, a 10 MB catalog, or 250 billion cache entries is the real case.
- **Distribution.** Which case is 90% of the traffic, and which is rare but large.
- **Repetition.** Do inputs repeat? A cache pays only when its hits save more than all its lookups cost.
- **Frequency.** Does the code run once at start, or per request, per item, per keystroke, per frame?
- **Location.** Is the data in memory, on disk, over the network, or in another process?

Multiply the per-item cost by the count. One byte per entry × 250 billion entries is 250 GB. A 1 µs syscall × 1 million requests per second is a full core. An overhead that's "too small to matter" often dominates at scale. The reverse is also true: don't tune a path that runs 10 times a day.

This step is done when N, the dominant case, and the frequency are written down, each with its source.

## 3. Baseline against the floor

For code that runs in a browser, read `references/web.md` → Measure and Split the metric first. Its budget is the target if the user gave none. For a memory leak, the baseline is `references/measurement.md` → Find a leak.

If the area can run, take a baseline of the goal metric on the workload from step 2, and one profile, before you read the code. Reading finds code that looks slow, but the profile finds code that is slow, so let it choose the hot paths for the sweep. If no benchmark exists, build one first; `references/measurement.md` covers how to do that and how to read the profile.

Apply `references/measurement.md` → Check each number to the baseline. If the error rate isn't near zero, ask the user whether to fix the failures first, outside this skill, or to measure only the successful runs. A fast error is a reliability problem, not a win.

Estimate the floor for the work the result needs. Use one of these:

- **Rough costs.** The latency and bandwidth of each memory, disk and network level the work touches.
- **A naive reference.** `cat file > /dev/null` for read speed. `dir /s` or `find` for a directory walk. A simple loop over the same data. The same operation in another tool.
- **A comparable case.** The same operation on similar hardware, or a sibling feature in the same app that is fast.

For a regression, skip the floor: the old number is the target.

Compare the baseline with the floor. If nothing can run, compare the number in the complaint, or the cost you trace, and grade each finding Traced or Suspected.

- **10× or more off the floor.** There is a hidden cost. Find it.
- **In between.** Sweep every category in step 4: the gap can be one cost or several small ones.
- **Near the floor.** Sweep category 1 of `references/signals.md` and question the requirement, then stop and report. At the hardware limit, more cleverness gains nothing.

If the user gave no target, set the done condition here from the gap, and tell the user.

## 4. Sweep for signals

Read the area with `references/signals.md` open. For code that runs in a browser, also open `references/web.md` → Signals.

Take the hot paths from the profile. Without one, they are the code that runs per item, per request, or per frame at the largest N. Time that code at several input sizes if you can.

On each hot path, check category 1 first, then the categories that match the goal and the class from `references/measurement.md` → Triage before you profile:

1. Work that does not need to happen.
2. Hidden cost in abstractions, and algorithmic cost.
3. Per-item fixed cost.
4. Memory and data layout.
5. Allocation, GC, and runtime behavior.
6. Concurrency and contention.
7. I/O, syscalls, and network.
8. CPU and hardware detail.
9. Startup and load time.
10. Perceived speed.

Stop early on a path once you find a win that is large for the goal.

Follow calls down into libraries, the framework, and the runtime. When a library call is on a hot path, read its source or its docs, and write down what it really costs.

Look above the code too, because sometimes the requirement itself is the cost. Put requirement changes in their own list, since they are the owner's decision.

For a large area, split the sweep by sub-module or by hot path. Give each subagent the goal, N, its hot paths, and the full paths of the reference files. Each subagent returns findings with `file:line`, the mechanism, and the evidence, plus its Checked and fine lines and requirement changes. Run the site checks of step 5 yourself.

The sweep is done when every hot path is either a finding or a Checked and fine line.

## 5. Confirm

A signal is a hypothesis. Confirm the large ones, using `references/measurement.md`, before you report them as fact.

Start with the cheapest check that can prove you wrong:

1. Trace the path from end to end. Count the calls, the allocations, and the round trips for one realistic input.
2. Check that the N you assumed is real.
3. If you can run the code, measure.

Give each finding a confidence level:

- **Measured.** You ran it, and the numbers show the cost.
- **Traced.** You read the full path and counted the work, but didn't run it.
- **Suspected.** The pattern matches, but you didn't trace or run it.

Before you trust a number, apply `references/measurement.md` → Check each number.

Before you keep a finding, check that it holds at this site:

- Nothing upstream already fixes it: a cache, a prefetch, pagination, a batch loader.
- The path is hot at the real N and the gain noticeable; if not, say it's fast enough and offer no cleanup. Tests, admin-only tools, migrations, and code behind a disabled flag rarely are.
- Each `file:line`, count, and "X is absent" claim matches the code. Search for it again.

Rank the findings by expected gain × confidence ÷ cost. Zero findings is a valid result.

## 6. Fix

In report mode, skip to step 7. If the user then asks for fixes, come back here with the findings they chose, and report again at the end against the same baseline and target.

Take the findings in rank order. For each one:

1. Before you see a result, write down the gain you expect and the decision rule: a relative threshold above the noise, an absolute floor, and the run count.
2. Make that one change. Keep the old version as the correctness oracle: run both on the same real inputs and check that the output matches, because tests can stay green while the running program breaks. If the file is in live use, such as an installed script or a symlinked config, work on a copy until it passes.
3. Measure, and judge the change by `references/measurement.md` → Keep or revert, before you start the next one.
4. Profile again. A new hotspot goes back to step 4 for that path.

This step is done when a rule in `references/measurement.md` → When to stop applies, and each kept change passes the removal check in Keep or revert.

## 7. Report

Open with a header:

- **Goal and metric.**
- **Target or done condition.**
- **Workload.** N and its source.
- **Floor.** The estimate and its method.
- **Baseline.** The number, with the build, the machine, lab or field, and the error rate.
- **Final.** In fix mode, the number after the kept changes, under the same conditions, and whether it meets the target or done condition. If it doesn't, say how far off it is and what the remaining cost is.

Then give each finding in rank order:

- **Where.** `file:line`.
- **What.** The extra work, in one sentence.
- **Why it costs.** The mechanism, with the real N.
- **Gain.** The goal it serves and the size. A gain is capped by the path's share of the total: removing a path that takes 10% of the time makes the whole at most about 11% faster. Without a measurement, say large, medium, or small instead of a figure. Gains on the same cost overlap, so their sum stays below the baseline.
- **Fix.** The move, plus a cheaper alternative if one exists.
- **Cost.** What the fix costs the other goals, complexity, compatibility, correctness risk, and where the win stops applying. The goals trade against each other: batching raises throughput and delays each item, a cache cuts latency and costs memory, a busy loop cuts latency and burns a core.
- **Evidence.** Measured, Traced, or Suspected, plus the step that would confirm it.
- **Guard.** The cheapest check that fails if the cost comes back. Prefer a count (queries, allocations, renders, bytes) to a time limit, because counts don't flake. Assert that the count doesn't grow with N, or set an upper bound with headroom, not an exact number.

Then give:

- **Requirement changes.** Wins that need a product or design decision.
- **Checked and fine.** One line for each hot path you checked that has no problem, so the user knows the sweep covered it.
- **Not swept.** Each hot path you didn't check, and why.
- **Tried and reverted.** In fix mode, each attempt you reverted and its number, so nobody tries it again.

If you stopped near the floor, the report is the header, the result of category 1 and the requirement check, and Checked and fine. With zero findings, the report is the header, Checked and fine, and Not swept.

Leave out micro-optimizations the compiler or runtime already does, such as shifts for powers of two, and wins on paths that don't run often enough to matter.
