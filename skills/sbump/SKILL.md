---
name: sbump
description: Upgrade everything a repository pins to its latest version - packages, the language runtime, the package manager, CI actions, container images and downloaded binaries - fix what the upgrades break, and report what was held back and why. Use when the user asks to update, upgrade or bump the dependencies, or one of them. Not for swapping one dependency for another.
license: MIT
argument-hint: '[dependency or area]'
---

Upgrade what the repository pins, and nothing else. The user expects a diff of version changes, plus only the code changes those versions force.

With a dependency or an area in `$ARGUMENTS`, upgrade only that, along with the packages released in step with it. Otherwise upgrade everything.

## 1. Find every pin

Dependency tools list only the packages in a manifest, so search the repository for the rest:

- Packages in every manifest of the workspace, with its catalogs, overrides and patched packages.
- The language runtime, wherever it is named: a version file, `engines`, a toolchain setting, CI, a container image, docs. One version often sits in several places that must match.
- The package manager itself.
- CI actions and reusable workflows. Keep an action pinned to a commit pinned to one, with its version comment updated.
- Container images, and binaries or tools that a script, a workflow or a config file downloads by version, with their checksums.
- Vendored copies of a library that is published.

Read what the repository says about upgrades too: its agent and contributor docs, comments beside a pin, and the config of any update bot, whose ignore rules are deliberate holds.

## 2. Upgrade

Run the repository's checks once before you change anything, so you know what already fails.

Look each latest stable version up in its registry or release page, since the versions you remember are out of date. Stay on a prerelease line only where the repository is already on one.

Take minor and patch versions together. Take each major version on its own: read its changelog or migration guide for what this repository uses, make the code changes it forces, and run the checks before the next. Use the project's own command for the lockfile, never an edit by hand.

For each override, patch and workaround tied to a version, check whether the new version makes it unnecessary, and remove it when it does.

Hold a dependency back when:

- its latest version is newer than the repository's minimum release age. Take the newest version old enough, and leave the setting as it is unless the user says otherwise;
- another dependency, the runtime or the deployment target doesn't support it yet;
- a comment, a doc or the update bot's config holds it on purpose;
- it needs a decision that isn't yours, such as a change users would notice or a rewrite far larger than the upgrade.

A failing check is not a reason to hold back until you have traced the failure and found that one of these is its cause. Fix the code the upgrade broke, instead of loosening a check, adding a type escape or skipping a test.

Leave out what the upgrade doesn't need: new features of the new version, refactors, new tests or tooling, and unrelated problems you notice. Mention those that matter in the report.

## 3. Check

Run every check the repository has, including the build, on the final lockfile. For a change that only shows at run time, such as a framework, a bundler or a UI library, start the program and use what depends on it. Search again for each old version of the runtime, the package manager and the tools, since a missed copy fails later, in CI or a deploy.

## 4. Report

Go through the pins from step 1 again, in the files themselves: each one belongs under Upgraded, under Held back, or in a line that says it was already on its latest version.

- **Upgraded**: a table with the name, the old and the new version, and what it changes for this repository when that is more than the number.
- **Held back**: the version it stays on, the latest version, the reason, and what would release it. Include the holds the repository documents. For a version that is too new, work out the date it reaches the minimum release age. Say so when nothing was held back.
- **Code changes** the upgrades forced, and overrides or patches removed.
- **Checks**: what ran, and what failed before the upgrade too.
