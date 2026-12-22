---
name: scopy
description: Copy Claude's last chat reply to the clipboard as markdown that pastes cleanly into chat apps with limited markdown support, such as Slack, Teams, or Discord. Use when the user says "copy that for Slack", "clip that", "copy your last reply", "put that on my clipboard for chat", or asks for it as a block quote, with a quote marker or ">" before each line.
license: MIT
compatibility: Requires macOS (pbcopy)
---

Copy the prose of your last reply in this conversation, word for word, without tool output or
system reminders. Pipe it into `node scripts/clip.ts` through a heredoc with a quoted delimiter
(`<<'SCOPY_END'`), so the shell leaves backticks and `$` in the text alone. The delimiter must not
be a line of the text, or the shell runs the rest as commands. Add `--quote` only when the user asks
for a quote, a block quote, or a ">" before each line. Then tell the user it is on the clipboard,
without printing the text again.
