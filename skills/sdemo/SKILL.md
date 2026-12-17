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

The video records the tab you drive with the `agent-browser` CLI. Before each action you run `say` with one line, which ElevenLabs voices; the line starts playing as `say` returns, so the action follows at once. `scripts/sdemo` (relative to this file) records the tab, cuts the time you spend thinking, and lays the voice in, as an mp4 under GitHub's 10 MB attachment limit. Run it with `bash`, since an install can drop its execute bit. It runs on macOS's own bash 3.2 and needs `agent-browser`, `ffmpeg` and `pnpm` on the PATH. When one is missing, take a screenshot instead and tell the user which.

The voice needs an ElevenLabs API key in `ELEVENLABS_API_KEY`, or in the login keychain under the service `ELEVENLABS_API_KEY` (`security add-generic-password -a "$USER" -s ELEVENLABS_API_KEY -w`, which prompts for it). The script reads it from there into the environment. Keep the key off every command line and out of every output. `SDEMO_VOICE` picks another voice id.

## 1. Pick where to try it

- **A dev server from the change's checkout**, almost always: start it in the background and poll it with curl until it answers. Read the repo's AGENTS.md or README for how it runs and what it needs.
- **A deployment**, when the change needs real data or the deployed setup and the deployment opens without a login the browser can't do.

## 2. Rehearse, then record

Do the flow once without recording, so the take has no dead ends: `agent-browser open` the page, `agent-browser snapshot -i`, act on its refs. Then go back to where the flow starts, and:

1. `export SDEMO_DIR=<an absolute path in your session's temp folder>/sdemo`, then `bash scripts/sdemo start`, with the page already open.
2. For each step: `bash scripts/sdemo say "<line>"`, then do it with `agent-browser` in the same command. Lines are short first-person sentences people can hear in about 2 seconds, written to be said (words, not symbols or paths): "Opening the settings page", "Turning on dark mode", "The page switches to dark: it works".
3. `bash scripts/sdemo stop <temp folder>/<flow>.mp4`

- Narrate a result ("it works", "the message is posted") only once a snapshot or `get text` shows it. When the flow fails, record the failure and say so. A video claims only what its screen shows.
- The take keeps each line from when it starts until it has been said plus 1.5 seconds, or until the next line starts, and cuts the rest, so take your time between steps. For a step whose result takes longer to appear, such as a page load, give it `say --hold <seconds>`.
- `AGENT_BROWSER_SESSION` picks the browser session, for both the script and `agent-browser`.
- When `stop` says the video is over 10 MB, record a shorter take.

Watch the result before you attach it: pull a frame from each step with `ffmpeg -ss <s> -i <flow>.mp4 -frames:v 1 <frame>.png` and look at them.

## 3. Attach it

Attach it to the PR as a comment: `gh pr comment <pr> --body "<a line on what the video shows>" --attach <flow>.mp4`. GitHub renders the video as a player. A screenshot works the same way (`agent-browser screenshot`, then `--attach '<file>.png#<alt text>'`). Then give the user the comment's URL.
