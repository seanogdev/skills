# Writing text an agent reads

Anthropic's guidance decides. Fetch the page for what you are writing, since it changes with the models:

- A skill: https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices
- `CLAUDE.md`, `AGENTS.md` or a rule file: https://code.claude.com/docs/en/memory
- Choosing between an instruction, a skill and a hook: https://code.claude.com/docs/en/best-practices

The rest of this page adds what helps most when a retro changes a file that already exists.

## Is it worth a line?

- Write only what the agent cannot find by looking: the unwritten convention, the reason behind a choice, the gotcha. A copy of what `package.json`, `--help` or the folder layout says goes stale.
- Ask of each sentence whether the agent would act differently without it. When it would not, delete the whole sentence instead of trimming words.
- Keep each meaning in one place. Edit the line that covers the topic instead of adding a second one.

## Where it goes

- Text loaded in every session costs every session, so it has to matter to most of them.
- Keep in the main file what every run needs. Move what only some runs need to its own file, behind a pointer.
- A pointer's wording decides whether the agent follows it. Say what the file holds and when to read it. When a file that matters goes unread, sharpen the pointer before you copy the file's text inline.
- A skill's description is a pointer too: what it does, then one trigger for each distinct case, not several phrasings of one.
- Keep a rule beside its reason and its exceptions.

## How to word it

- State the current rule and why it holds. Leave out the session, incident or PR that prompted it.
- Say what to do. Keep a prohibition for a hard limit, and pair it with what to do instead.
- Use a well-known term where one carries the idea (tracer bullet, idempotent), and the same term throughout.
- End a step on a condition the agent can check, and make it cover everything: "every changed model has a migration", not "update the migrations".
- Give exact commands where a slip breaks something, and the goal where judgement decides.
