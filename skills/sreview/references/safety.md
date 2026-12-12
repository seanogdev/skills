# Safety lens

Find where the change lets someone do what they should not, exposes what should stay private, or does damage that cannot be undone. Every finding names who can trigger it, with what input or sequence, and what they get or what is lost.

Look for:

- **Untrusted input.** Input from outside the process (a request, a file, a URL, a message, a model's output, an environment value set by someone else) that reaches a query, shell, file path, template, HTML, redirect, deserializer or eval without the escaping or validation the repo uses elsewhere.
- **Permissions.** A check on who may read or do something that is missing, checked only on the client, checked against the wrong object, or skipped on one path to the same action.
- **Secrets and private data.** Keys, tokens or personal data in code, logs, error messages, responses, analytics or client bundles; secrets compared in a way that leaks them.
- **Irreversible operations.** Deletes, overwrites, sends and payments that can run on the wrong target, run twice, or run without the confirmation or soft-delete the repo uses for the same kind of action.
- **Stored data.** Migrations that cannot run on existing rows, or lock or rewrite a large table; changes to a stored or wire format that existing readers, older clients or queued jobs cannot handle; no way back if the deploy is rolled back.
- **Dependencies.** A new or upgraded dependency: what it pulls in, whether it runs install scripts, whether the lockfile change matches the manifest change, and whether the repo already has a dependency that does the job.

## The bar

- Trace the path from where the input or actor enters to where the harm happens. Read the guards on the way, including middleware, framework defaults and the repo's own helpers.
- Before reporting, look in the source for what disproves the finding: validation upstream, a type that rules the input out, a permission layer the route sits behind, a caller that never passes untrusted values.
- Run the base branch through the same trace. A hole the base already has is pre-existing, unless this change makes it newly reachable or worse.
- A theoretical attack with no path from a real entry point is not a finding.
