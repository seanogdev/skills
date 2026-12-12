# Correctness lens

Find where the changed code gives someone a wrong result: a user, a caller, or the data. Every finding names concrete inputs or a concrete sequence of events and the wrong result they produce.

Look for:

- **Regressions.** Behaviour the base branch had that the diff removes or changes: a caller of a changed function that now gets something different, a renamed field still read under its old name, a removed branch some path still needs. This includes an edit made only to satisfy a type checker, such as a coercion, a fallback or a guard, when the consumer acts differently on the new value.
- **Logic.** Wrong conditions, off-by-one, inverted checks, wrong operator, wrong order of operations, state updated in one place but not another.
- **Edges.** Empty, null, missing, zero, duplicate and very large inputs; the error, loading and partial states; first run and repeat run; concurrent or out-of-order events.
- **Errors.** Failures swallowed, logged and ignored, or turned into a silent default; an error path that leaves state half-written.
- **Performance with a size.** Work that grows with input in a way users will feel: name the event, the input size and the cost, such as "a 500-row list fires 500 requests".

## The bar

- Trace the path from a real caller to the defect. Read the whole function and its callers, not the hunk.
- Before reporting, look in the source for what disproves the finding: a guard upstream, a type that rules the input out, a test that covers it, an owner that guarantees the value.
- Run the base branch through the same trace. A defect the base already has is pre-existing, unless this change makes it newly reachable or worse.
- Skip what a linter, type checker or test run in the repo's CI already reports.
