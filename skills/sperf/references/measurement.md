# Measurement

Use this file to take a baseline, to confirm a signal, and to judge a change.

## Triage before you profile

Watch the resource meters during the slow operation. The shape tells you the class of problem:

- **One core at 100%, no disk or network activity.** A CPU bug in one thread. It is not "loading".
- **All cores idle, and the operation is still slow.** Waiting: a lock, a network call, a sleep, a slow disk, another process.
- **Some cores idle under load.** Too few workers, or contention that serializes them.
- **Spikes on a regular period.** Background runtime work, such as a GC or a timer.
- **Throughput flat as threads increase.** Contention on shared memory or a lock.

Classify the bottleneck before you pick a technique. CPU-bound, memory-bound, I/O-bound, and waiting each need different fixes. A fix for the wrong class does nothing.

## Pick the tool by the question

| Question                        | Tools                                                                                                                                              |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Where does CPU time go?         | A sampling profiler and a flame graph: `perf`, `py-spy`, `pprof`, `cargo flamegraph`, Instruments, Chrome DevTools, async-profiler                 |
| Why is the CPU stalling?        | Hardware counters: `perf stat` (IPC, branch misses, cache misses), `cachegrind`. Same instruction count at lower IPC means stalls, not extra work. |
| Where does the waiting happen?  | Off-CPU tools: eBPF (`offcputime`, `runqlat`), `strace -c`, ETW/WPA on Windows                                                                     |
| Is the cost in another process? | A system-wide trace. The cost can be in a broker, a service, or the kernel.                                                                        |
| Where does memory go?           | A heap profiler, allocation counts per item, the real `sizeof` of each struct                                                                      |
| Does it scale?                  | Throughput vs thread count, on the target hardware                                                                                                 |
| Is it O(n²)?                    | Time per operation across a whole run. A rising line means cost grows with size.                                                                   |
| Which cache level limits it?    | A sweep of input size from KB to GB. Steps in the curve show L1, L2, L3, and RAM.                                                                  |
| What does the machine run?      | The disassembly, the JIT's optimized code, VM builtin names in the profile                                                                         |

## Read a profile

- **Read total time first, then self time.** A function with high total time and low self time is a caller. Go down into its callees.
- **`[unknown]` frames mean missing symbols.** Fix the symbols before you read the stacks.
- **Follow the critical path.** For overlapping async spans, the path that sets the end time matters. The largest sum of span times can be work that overlaps and costs nothing.
- **Parse a large capture with a script.** Heap snapshots and long traces are too large to read raw. Read the summary the script prints.
- **Profile again after each fix, on the same workload.** The bottleneck moves, often to a different kind of cost. Work that moved is not work removed: check that the time did not reappear in a callee, a later phase, or the first use.

## Split the number into phases

Break the metric into parts that add up to the total: parse, query, render, serialize. Add an "unaccounted" part for the gap between the sum and the total. Fix the phase that owns the time, and only that phase.

Time the operation at several input sizes and fit a line. The intercept is the fixed cost per call, and the slope is the cost per unit. They need different fixes: batching for the intercept, the algorithm for the slope.

An empty-call probe isolates the intercept: time a call that does no work, at the real state size. If it is slow, the cost is fixed overhead, or it grows with state size and not with the work.

## Build a benchmark you can trust

- **Profile the build that ships.** Release mode, `-O2` or `-O3`, and the production target-CPU, LTO, and PGO flags. A debug build makes every other number wrong.
- **Use real, worst-case input.** A real edit trace, a real large file, an edit at the start of the file, a real user's data folder. Synthetic averages hide the problem. Measure the common case next to the worst case. A change that makes the common case slower is not a win.
- **Control the machine.** Pin the CPU frequency. Run several times. Report the median and the spread.
- **Measure the noise before you compare.** Run the baseline against itself, and set the threshold of the decision rule above that noise. Alternate A and B runs, and take fresh numbers for both sides. A difference inside the noise is "can't tell", which is not the same as "no change".
- **Use two clocks when wall time is noisy.** Instruction counts are stable, so iterate on them. Confirm on wall time, and revert a win that shows only in the counts.
- **Record the conditions with each number.** The commit, uncommitted changes, and tool and runtime versions. A fresh checkout or a new machine is a new baseline.
- **Label each number lab or field.** A lab number comes from a trace on your machine and finds causes. A field number comes from real users and shows whether they feel it. When there is no field data, report it as unavailable, not as a pass.
- **Separate cold from warm.** Caches hide bugs.
- **Separate latency from throughput.** Independent queries measure throughput. A dependent chain measures latency.
- **Measure CPU time as well as wall time.** A spin lock looks fast on wall time and burns cores.
- **Report tails, not only means.** p99 and max.
- **Keep a holdout set.** A benchmark suite becomes a target, and code overfits to it. Check on real inputs the tuning never saw.
- **Change one thing at a time.** Measure each change alone and together. With one change per commit you can bisect the gains later.
- **Test on the target hardware.** A laptop hides contention that a 2-socket server shows. A trick that wins on one CPU and bus can lose on another.

## Check each number

A number you cannot explain is not yet a result. For each one:

- **Name the limit.** Say what stops it from being twice as fast, and what would make it half as fast.
- **Prove the work ran inside the timed region.** An unawaited promise, a discarded result, a lazy iterator nobody drained, or a compiler that deleted the loop all time nothing.
- **Count errors and check the output.** A rejection is fast. A run that fails half its requests looks like a speedup.
- **Check that the measurement tool is not the bottleneck.** A pipe viewer or a logger can cap the number you see.
- **Compare like with like.** Run both sides with the same flags, warm-up, pool sizes, and data. Check that the new version is not also carrying algorithmic fixes the old one lacks, and that both sides are equally durable.

## Distrust these

- **The folk explanation.** "It is a big app." "This algorithm is slow." "The other one is fast because of its language." Test each with a controlled comparison.
- **A speedup larger than your model predicts.** Check the baseline first. A compiler regression in the old build can make a small gain look large.
- **A microbenchmark of the pathological case.** It can reward behavior that hurts real use, such as an unfair lock.

## Find a leak

A leak shows as growth across repeats of one action, so one snapshot cannot show it.

1. Do the action once to warm up. Force a GC and take a heap snapshot.
2. Do the action and undo it 10 times: open and close the dialog, or navigate there and back.
3. Force a GC and take a second snapshot.

Compare the two. Object counts that grew by a multiple of 10 belong to the leak. Follow each one's retainer chain to the root that holds it.

Read the shape of the growth over time. A steady climb is a leak per action. A step and then a flat line is a cache that fills to its limit. A sawtooth with a rising floor means the GC cannot reclaim something. One drop in memory is not a fix: repeat the cycle and check that the line stays flat.

## When the profiler shows nothing

- Contended atomics look like slow ordinary instructions spread across the profile. Suspect contention when scaling is flat.
- Bisect by removal. Delete layers until the smallest reproduction still shows the problem.
- Look at the data, not only the code. Dump the input the slow path gets.

## Keep or revert

Judge each change against the decision rule you wrote before the run:

- **Keep** a change that clears the threshold and keeps every test green.
- **Revert** a change inside the noise, and a win that turns a test red.
- **Log** each reverted attempt with its number. The report lists them.

Before you quote the final gain, remove each kept change once and measure again. A change that no longer pays alongside the others goes. Run the best result again too, because the best of many noisy runs is partly luck.

## When to stop

- The target or the done condition is met.
- The profile is flat: no path holds a large share of the time.
- Several fixes in a row each gave little. A default: three in a row under 5%, unless the user set a different bar.
- Two attempts at the same hotspot failed. Move to the next hotspot.
- The code is at the hardware ceiling: memory bandwidth, disk speed, line-fill buffers.
- The added complexity costs more than the gain.
- The next bottleneck is outside the area you were asked to look at. Report it and stop.
