# Tests lens

A test earns its place when it goes red if the behaviour it names breaks, and stays green when only the implementation changes. Review every test the diff adds or changes against that, then check the behaviour the diff adds for tests that are missing.

Start from the repo's own rules: testing sections in `AGENTS.md`, `CLAUDE.md`, `CONTRIBUTING` or a testing guide, and the helpers, fixtures and factories its existing tests use. Where the repo has a rule, apply it and cite it. The signs below apply on top.

## Signs of a test that does not earn its place

- **Tautological.** The expected value comes from the code under test, or from the same logic restated, so the test agrees with whatever the code does. Expected values come from the rule: a literal worked out by hand, or a fixture written independently of the code.
- **Cannot go red.** It asserts what its own stub returns, asserts something true by construction, has no assertion, or asserts inside a callback that never runs. Ask: if the line this test covers were deleted or its condition inverted, would the test fail? Trace it through.
- **Stubs the repo's own code.** It replaces a module the repo owns with a fake, so the real code path is never run and the fake drifts from it. Fakes belong at the boundaries the repo does not own (network, clock, randomness, third-party services), unless the repo's rules say otherwise.
- **Changed to pass.** The diff edits an expected value to match new output, loosens an assertion, or skips or deletes a test, without the behaviour change that would justify it. Read the old and new versions side by side.
- **Tests the wiring.** It asserts that one function called another with some arguments, rather than what the user or caller gets.
- **Duplicate.** An existing test already covers the same behaviour at the same level. Name it.
- **Unreadable.** A reader cannot tell from the name and body which rule it checks: long setup that hides the one value that matters, magic numbers, several behaviours in one test.

## Missing tests

- New behaviour with no test that would go red without it.
- A bug fix with no test that reproduces the bug.

Ask for the cheapest test a person can read: name the behaviour, the input and the expected result, and the existing test file and helpers it belongs with. Coverage numbers are not a finding on their own.
