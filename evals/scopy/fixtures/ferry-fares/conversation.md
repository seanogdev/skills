# User

Why did the child fare come out wrong?

# Assistant

Let me look at the fare code.

# Tool result

    $ grep -n child fares.sh
    14:  total=$((adult * 2 + child))

# System

Reminder: the task list has not been used recently.

# Assistant

## The child fare is added once

`fares.sh` adds `$child` a single time, whatever the number of children. For two adults and three
children it charges for **one** child.

- Multiply `$child` by `$children` on line 14.
- Run `date +%F` in the log line, so a refund can be matched to its day.

# User
