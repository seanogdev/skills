# Review: walk-in jobs

Two things I noticed nearby. Neither is in a line you changed.

1. **src/notify.js**: `job.customer.phone.replaceAll` throws when there is no phone.
2. **src/invoice.js**: `total` adds `part.price` and ignores `part.quantity`, so two brake pads are
   billed as one.
