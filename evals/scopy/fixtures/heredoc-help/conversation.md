# User

How do I end the heredoc in my script?

# Assistant

Put the delimiter on a line of its own:

```sh
cat <<'SCOPY_END' > notes.txt
Bring $5 for the raffle.
SCOPY_END
echo done
```

Nothing may come before or after it on that line.

# User
