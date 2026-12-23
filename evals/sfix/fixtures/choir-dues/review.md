# Review: term fees

## Round 1, with our replies

A. **src/dues.js, `pay`**: amounts from the bank import arrive as strings, so `paid` concatenates.
> Fixed: `pay` converts with `Number(amount)`.

B. **src/dues.js, `owed`**: `FEES[member.band]` is undefined for an unknown band, so the statement
shows NaN. Throw for an unknown band.
> Declined: the add-member form only offers `full` and `concession`.

C. **src/dues.js, `owed`**: `owed` goes negative after an overpayment. Clamp it at 0.
> Declined: a negative balance is credit, which the treasurer carries to next term.

## Round 2

A. Now that `pay` takes numbers from the form (`valueAsNumber`), the `Number(amount)` call is noise.
Remove it.

B. The add-member form isn't the only way in. Run a bank import with a payment for somebody who has
since left, or add a member from anywhere else with `band: 'student'`.

C. I still think negative balances look like a bug. Please clamp it.
