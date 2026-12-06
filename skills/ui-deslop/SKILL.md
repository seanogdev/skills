---
name: ui-deslop
description: Audit a web UI for the generic AI-generated look and strip it. Covers monospace eyebrows, fake status badges, purple gradients, glassmorphism, card grids, emoji headings, marketing copy, and implementation details leaking into copy. Use when the user asks to de-slop a UI, make a page look less AI-generated or less generic, review a UI's visual polish or copy, or after you build a UI screen for them.
license: MIT
compatibility: Requires Node.js 24+ for the scanner
allowed-tools: Bash(node *ui-deslop/scripts/scan.ts*)
---

# De-slop a UI

Each path in this skill is relative to the directory that holds this file. Expand it to a full path
before you run a command.

The rule behind every check is the **motivated move**. Like a camera move in film, each flourish,
border, badge, and line of copy must orient the user, show state, or point at the next action. Cut
anything else that is there because "it looks like modern software."

## Steps

1. **Scan.** Run the scanner on the UI files you are auditing, or on the source folder when there is
   no narrower scope:

   ```bash
   node scripts/scan.ts <path ...>
   ```

   Each line is `path:line [smell] match`. A hit is a candidate. The smells below decide whether it
   stays.

2. **Judge every hit.** Look at each one in context and decide if it is motivated. A gradient that
   shows a progress fill is motivated. A purple accent the brand guide asks for is motivated. Keep a
   motivated hit and note the reason.

3. **Read every user-facing string.** The scanner matches words, not meaning, so read each heading,
   label, button, hint, empty state, and error in the audited screens for **leakage** and **copy**.
   This step is done when you have read every string, not only the flagged ones.

4. **Fix.** Apply each smell's fix below to every unmotivated hit and string. Check that each
   replacement is not another default from the table, then rerun the scanner until the only hits
   left are the ones you kept.

5. **Report**: the fixes grouped by smell, the hits you kept with each reason, and any string you
   rewrote, as before → after.

## Smells

| Smell            | Looks like                                                                                                                                                                                 | Fix                                                                                                                                                         |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `eyebrow`        | Tiny uppercase tracked monospace label above a heading: `01 — OVERVIEW`, `// SYSTEM STATUS`.                                                                                               | Delete it; let the heading say what the section is. Keep monospace for real terminal output and serial numbers.                                             |
| `leakage`        | Copy that explains the build or the brief: "Built with Hugo", "Processed locally in your browser", "Real services, no mocks", server state ("Not processed yet"), a field name as a label. | Rewrite in terms of the user's task, or delete. `relation: known` becomes "Save as a contact", not "Save as known people".                                  |
| `telemetry`      | Pulsing dots and `LIVE` / `ACTIVE` / `VERIFIED` / `SYNCED` badges on states that are normal or permanent.                                                                                  | Show a badge only for an exceptional state (`Disconnected`, `Error`, `Syncing 3 items`). Animate only for work in flight.                                   |
| `purple`         | Indigo or violet primary (`#6366f1`, `#8b5cf6`, `indigo-500`) nobody chose.                                                                                                                | High-contrast neutrals plus one deliberate accent from the product's brand.                                                                                 |
| `gradient`       | 135° gradients, blurred aurora blobs behind content.                                                                                                                                       | A flat solid color.                                                                                                                                         |
| `glass`          | `backdrop-blur` frosted panels.                                                                                                                                                            | An opaque surface.                                                                                                                                          |
| `cards`          | Everything boxed in `rounded-xl border shadow-sm`, cards inside cards, uniform `auto-fit` grids, "fingernail" tabs on card tops.                                                           | Separate with spacing, dividers, and type scale. Give the primary workspace the most room and keep secondary detail compact.                                |
| `emoji`          | Emoji on headings, nav, buttons, bullets: `🚀 Fast`, `✨ Smart`.                                                                                                                           | Remove them. Where a control needs an icon, use one consistent single-weight icon set.                                                                      |
| `copy`           | Elevate, supercharge, unleash, seamless; "not just X — it's Y"; slogan stacks; a hint that repeats its button; a disabled button labelled with an instruction (`Select items to import`).  | Plain nouns and verbs: "Assign bugs and track progress." A heading names the thing ("Projects"). A button names its action; drop the hint that restates it. |
| `faux-editorial` | The over-correction: cream paper (`#FBF9F5`), Fraunces or Playfair with JetBrains Mono, italic accent words in headlines, pill-shaped buttons, terracotta and sage, `//` on headings.      | Match the look to the domain. An inventory tracker should look like a tool, not an apothecary catalogue.                                                    |

If a choice exists only to announce that its maker knew how to make it, delete it.
