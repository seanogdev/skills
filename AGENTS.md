# seanogdev/skills

Public Claude Code / agent-skills repo. Each skill lives at `skills/<name>/SKILL.md`. Write every
skill so it works on any machine:

- No machine-specific paths, shell functions, or other assumptions about one particular setup. A
  skill that needs those belongs in a personal machine-config repo instead, not here.
- Make each skill standalone where possible. Do not refer to another skill, in this repo or
  elsewhere. You cannot know which skills a user has installed. Put what the skill needs into the
  skill itself.
  The exceptions are skills installed together: `sship` runs `ssimplify` and `sreview` in its review
  phase, hands findings, comments, conflicts and failing checks to `sfix`, and runs `sqa` in its QA phase and `spr`
  for the body; `ssimplify`'s area mode hands its fixes to `sship` and leaves efficiency to `sperf`; `sfix` hands
  a conflict to `sconflict`, which hands the findings of its review back to `sfix`; `splan` hands its agreed plan to
  `sbuild`, and `sbuild` runs `ssimplify` and hands its finished work to `sship`. Each stops and tells
  the user when a skill it hands to is missing, except `splan`, which then builds the plan itself.
  `sretro` runs the `claude-api` skill bundled with Claude Code, and falls back to Anthropic's docs
  without it.
- Leave out how skills work, such as how `scripts/` and `references/` paths resolve. The harness gives an
  agent the skill's folder.
- Anthropic's guidance decides how a skill is written. After you write or edit one, run
  `/claude-api prompt-audit` on it.
- `license: MIT` in every `SKILL.md` frontmatter.
- Credit the skill or author a skill draws on under `metadata.credits` in its frontmatter, as
  `skill`, `author`, optional `organisation` and `url`, a list when there is more than one. A
  `CREDITS.md` would install with the skill as one more file.
- The repo root is also a Claude Code plugin root (`.claude-plugin/`). Adding a skill under
  `skills/` is enough; there is no separate list to update.
- The `Skill` tool never reads this repo directly. It reads the installed copy under
  `~/.agents/skills/<name>`, which `gh skill` pins to a commit at install time. Editing a
  `SKILL.md` here, even after a push, changes nothing a subagent sees until that install is
  refreshed. To test an edited skill, push it, then run `skills-update` before invoking it.

## Evals and tests

Each skill's evals and script tests sit in `evals/<name>/`, outside `skills/<name>/`, so they are not
installed with the skill and an agent using it cannot read the expected answers. `pnpm evals <name>`
spends real usage, so CI runs only the tests.

Read `evals/AGENTS.md` before you write a case, run evals, or trim or reword a skill that has them.

## The `session-pane` plugin

`plugins/session-pane` is a Claude Code mod, the marketplace's second plugin. It works in Claude
Code only, unlike the skills.

- Its buttons run skills by name, from `SKILLS` in `hooks/register.tsx`. Rename or remove a skill
  under `skills/` there too.
- CI has no `claude` CLI, so it runs neither the plugin's tests nor the engine's checks. Before a
  push, run `claude plugin validate plugins/session-pane` and `claude plugin test
  plugins/session-pane`.
- The engine refuses to load a hooks module that puts `$` in an object (a property, a spread, a
  return value). Pass `$` to a helper as its own argument.
- Claude Code's `'claude-code'` types exist only where the engine writes them: into
  `.claude-plugin/types/` (git-ignored) when it loads the mod from a folder, such as with
  `claude --plugin-dir plugins/session-pane`, run interactively. The plugin's `tsconfig.json`
  repeats the engine's options instead of extending them, so CI can read it without those types.
  The engine's lib is es2023, so leave out later
  APIs such as `Promise.withResolvers`.
- An install updates only to a new `version` in `.claude-plugin/plugin.json`. Bump it with each
  change.
