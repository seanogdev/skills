---
name: sdemo
description: Show a visible change working, in a narrated screen recording of the browser on macOS (or a screenshot when one frame shows it), attached to its pull request. Use when a change touches what people see, or the user asks for a demo or a video of it working.
license: MIT
metadata:
  credits:
    - skill: ui-demo
      organisation: Vercel
      url: 'https://github.com/vercel/eve/tree/main/apps/templates/eve-board-factory-template/agent/skills/ui-demo'
---

When a change touches what people see, show it instead of describing it: a video for a flow people click through, a screenshot when one still frame shows it, or nothing when there is nothing to see (say so in the PR instead).

The video records the tab you drive with the `agent-browser` CLI. You write the narration first, one line for each step, and ElevenLabs voices each line as a clip. Before each action you run `say` with the line's number; the line starts playing as `say` returns, so the action follows at once. `scripts/sdemo` (relative to this file) records the tab, cuts the time you spend thinking, and lays the voice in, as an mp4 under GitHub's 10 MB attachment limit. Run it with `bash`, since an install can drop its execute bit. It runs on macOS's own bash 3.2 and needs `agent-browser`, `ffmpeg` and `pnpm` on the PATH. When one is missing, take a screenshot instead and tell the user which.

The voice needs an ElevenLabs API key in `ELEVENLABS_API_KEY`, or in the login keychain under the service `ELEVENLABS_API_KEY` (`security add-generic-password -a "$USER" -s ELEVENLABS_API_KEY -w`, which prompts for it). The script reads it from there into the environment. Keep the key off every command line and out of every output. `SDEMO_VOICE` picks another voice id.

## 1. Pick where to try it

- **A dev server from the change's checkout**, almost always: start it in the background and poll it with curl until it answers. Read the repo's AGENTS.md or README for how it runs and what it needs.
- **A deployment**, when the change needs real data or the deployed setup and the deployment opens without a login the browser can't do.

## 2. Rehearse, then record

Do the flow once without recording, so the take has no dead ends: `agent-browser --input-mode smooth --smooth-scrolling true open <url>`, so the pointer glides and the page scrolls on camera instead of jumping. Set the size the video will have before anything else, with `agent-browser set viewport <width> <height>` (1440 900 by default, wider when what the change shows doesn't fit), and collapse a sidebar that takes the room it needs. Then `agent-browser snapshot -i`, and act on its refs. Check each step with `snapshot -i` or `get text` rather than screenshots; the contact sheet at the end is where you look at the picture. When the flow changes data, write the commands that put it back, and run them before every take.

Write the narration to a file, one line for each step. Lines are short first-person sentences people can hear in about 2 seconds, written to be said (words, not symbols or paths): "Opening the settings page", "Turning on dark mode", "The page switches to dark: it works". Then:

1. `export SDEMO_DIR=<an absolute path in your session's temp folder>/sdemo`, then `bash scripts/sdemo voice <lines.txt>`. It prints each clip's length and what speech-to-text hears in it. Rewrite any line it mishears and redo that clip with `voice <lines.txt> <n>`.
2. Write the take as one script: `bash scripts/sdemo start`, with the page already open; for each step `bash scripts/sdemo say <n>` and then its actions, with `bash scripts/sdemo click <@ref|selector>` for each click, which glides the pointer to it where `agent-browser click` jumps; and `bash scripts/sdemo stop <temp folder>/<flow>.mp4` at the end. Go back to where the flow starts and run it. A retake is the same command.

- Narrate a result ("it works", "the message is posted") only once a snapshot or `get text` shows it. When the flow fails, record the failure and say so. A video claims only what its screen shows.
- The take keeps each line from when it starts until it has been said plus 1.5 seconds, or until the next line starts, and cuts the rest, so a wait between steps doesn't show. `stop` prints how long each line was kept and said.
- Change the cut without recording again: `bash scripts/sdemo cut <flow>.mp4 <n>=<seconds> ...` keeps line n for that many seconds after it has been said instead of 1.5, or until the next line starts, such as for a page that is still loading. It also picks up any clips you redid with `voice`.
- For music under the voice, run `bash scripts/sdemo beats <track>` for its tempo and where its beat first drops, then `cut <flow>.mp4 --music <track> --drop <seconds>@<n> --bpm <bpm>`: the drop lands as line n starts, and each line starts on a beat where its pause leaves room. `--music` alone lays the track from its start. The music dips while a line plays; `SDEMO_MUSIC_DB` sets its level, -8 by default.
- `AGENT_BROWSER_SESSION` picks the browser session, for both the script and `agent-browser`.
- When `stop` says the video is over 10 MB, record a shorter take.

Look at the contact sheet `stop` and `cut` write next to the video, the last frame of each line, before you attach it.

## 3. Attach it

Attach it to the PR as a comment: `gh pr comment <pr> --body "<a line on what the video shows>" --attach <flow>.mp4`. GitHub renders the video as a player. A screenshot works the same way (`agent-browser screenshot`, then `--attach '<file>.png#<alt text>'`). Then give the user the comment's URL.
