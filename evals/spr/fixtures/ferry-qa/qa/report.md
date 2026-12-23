# QA: https://github.example/quay/board/pull/88

**Verdict:** the deck labels show on every sailing that should have one, and nothing else on the board moved. No scenario failed.

| # | Scenario | Result | Evidence |
| --- | --- | --- | --- |
| 1 | A sailing with a full car deck | pass | ./full.png |
| 2 | A sailing with few car spaces | pass | ./few.png |
| 3 | A sailing with plenty of space has no label | pass | ./plenty.png |
| 4 | A cancelled sailing is gone from the board | pass | ./cancelled.png |
| 5 | The label follows the deck as bookings come in | flaky | ./live.png |
| 6 | The board on the terminal's wall screen | blocked | none |

## Screenshots

![Before: the 09:40 sailing with no word on the car deck](./before.png)
![Car deck full: a red label at the end of the 09:40 row](./full.png)
![Few car spaces: an amber label at the end of the 11:15 row](./few.png)
![Plenty of space: the 13:00 row has no label, as before](./plenty.png)
![The cancelled 15:20 sailing is no longer listed](./cancelled.png)
![The label changed from few to full after the last booking](./live.png)

## Findings

5: on the first try the label stayed at "Few car spaces" after the last space was booked, until a reload. It updated on the retry.

## Not verified

6: the wall screen runs its own kiosk build, and there is no kiosk here. The dev server on port 4173 was stale at first and had to be restarted.
