# Correctness lens

Find where the changed code gives someone a wrong result: a user, a caller, or the data. Every finding names concrete inputs or a concrete sequence of events and the wrong result they produce.

Look for:

- **Regressions.** Behaviour the base branch had that the diff removes or changes: a caller of a changed function that now gets something different, a renamed field still read under its old name, a removed branch some path still needs.
- **Logic.** Wrong conditions, off-by-one, inverted checks, wrong operator, wrong order of operations, state updated in one place but not another.
- **Edges.** Empty, null, missing, zero, duplicate and very large inputs; the error, loading and partial states; first run and repeat run; concurrent or out-of-order events.
- **Errors.** Failures swallowed, logged and ignored, or turned into a silent default; an error path that leaves state half-written.
- **Security.** Untrusted input reaching a query, shell, path, template or redirect; a check for who may do something that is missing or done on the wrong side; secrets in code, logs or responses.
- **Data.** Writes that can lose or corrupt data; migrations that cannot run on existing rows; changes to a stored or wire format that existing readers cannot handle.
- **Performance with a size.** Work that grows with input in a way users will feel: name the event, the input size and the cost, such as "a 500-row list fires 500 requests".

## The bar

- Trace the path from a real caller to the defect. Read the whole function and its callers, not the hunk.
- Before reporting, look in the source for what disproves the finding: a guard upstream, a type that rules the input out, a test that covers it, an owner that guarantees the value.
- Run the base branch through the same trace. A defect the base already has is pre-existing, unless this change makes it newly reachable or worse.
- What a linter, type checker or the repo's CI already catches is covered.
