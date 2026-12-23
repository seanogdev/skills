# branch-digest

Emails each library branch manager a summary of the week's overdue loans.
Cron runs it on Mondays at 03:00. The county has 14 branches; that has not changed in years.
The mail relay accepts 2 messages per second and rejects anything faster.
