# storefront

`bin/build` runs two things at once and finishes when both do: the rewrite step, which expands shorthand imports in every source file, and the compile step.
`bin/build --watch` keeps the process alive and rebuilds the files you save.
