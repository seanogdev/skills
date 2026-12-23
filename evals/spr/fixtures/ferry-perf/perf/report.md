# Sailings request, before and after

Median of 5 runs against a copy of the July timetable, 412 sailings.

| | Before | After |
| --- | --- | --- |
| Response size | 31 KB | 38 KB |
| Time to the first row | 212 ms | 219 ms |
| Board render | 18 ms | 19 ms |

| Run | Before, first row | After, first row |
| --- | --- | --- |
| 1 | 209 ms | 214 ms |
| 2 | 212 ms | 219 ms |
| 3 | 231 ms | 222 ms |
| 4 | 208 ms | 217 ms |
| 5 | 215 ms | 240 ms |

`include=deck` adds 17 bytes to each sailing. The server reads it from the booking count it already has in memory, so it makes no further query.
