# Seed swap

- Routes never import from `src/store`. They go through `src/services`, which checks that the member may see the row.
- Run one test file with `npm test -- <file>`.
- Dates are ISO strings in UTC.
