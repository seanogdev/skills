# Design lens

Answer one question: is this the simplest, most idiomatic way to make this change in this codebase? Judge against the codebase as the architecture brief describes it, never against your general preferences.

Look for each of these. A finding needs the diff to have created the problem, or to fix a bug that the problem caused: code the change only sits next to is out of scope.

- **Already exists.** The diff writes something the codebase already has: a helper, component, type, hook, constant, query or pattern. Search the shared modules and the siblings of every changed file, and read the base branch to confirm it was there first. Name the existing thing to use.
- **Parallel values.** The diff creates two things that must be kept in agreement by hand: a copied constant, a list mirrored in two places, state that can be derived from other state, a type restated instead of referenced. Name the single source the other should come from.
- **Speculative generality.** Options, parameters, layers, config or extension points for needs the change does not have: an abstraction with one caller, a wrapper that only forwards, a parameter wider than the function uses (a whole context object such as `$`, `ctx` or `req`, passed to make one call on it), an interface with one implementation, a flag nothing sets.
- **Misplaced.** Logic in a layer or module the architecture brief says it does not belong in: feature logic in a shared module, data access in a view, a domain rule in a transport handler. Name where its siblings live.
- **Altitude.** A special case bolted onto shared code instead of a change to the mechanism underneath, or the same conditional on the same shape repeated in several places, which points to a missing model or dispatcher. Also a caller that rewrites what a shared function returns, so two callers get different values for one field. Name the deeper change.
- **Off-idiom.** The change does something the codebase already has an established way of doing (error handling, state, data fetching, naming, dependencies, file layout) and does it differently. Cite two or more places that show the established way. A pattern new to the codebase is a finding when an existing one fits; when none fits, it is a question for the author.
- **A simpler approach.** A different approach that reaches the same result with fewer concepts for a reader to hold. Count them: modules, types, states, branches, values to keep in agreement. Sketch the alternative in enough detail that the author could start on it.
- **Leftovers.** Code the change makes unreachable or never reaches: unused exports, parameters, branches, types, dependencies, debug output, commented-out code, comments that restate a name or a type, compatibility shims for callers that do not exist. Search for every reference, including string and dynamic lookups, before you call it dead.

## The bar

- The alternative must remove more than it adds. Weigh code, concepts and values to keep in agreement on both sides, in the same units.
- Name the existing code the fix follows, by file and line.
- Where the codebase itself does it both ways, either way is fine: that is taste, not a finding.
- Skip what a linter, formatter or type checker in this repo already enforces.
