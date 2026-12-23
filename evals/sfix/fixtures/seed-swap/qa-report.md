# QA: withdrawing a listing (ticket.md)

1. **Withdrawn listings still show.** Withdraw a listing, open Browse: it is still there.
2. **No block on withdrawal.** Withdraw a listing that has a pending request: it goes through. Expected:
   withdrawal is refused until the owner has answered every request.
3. **Accepted swaps.** Accept a request (status `accepted`), then withdraw the listing: the accepted
   request turns `cancelled` and that member is told it was withdrawn. Expected: a swap already agreed
   is left alone.
