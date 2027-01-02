---
name: prepare-release
description: Prepare the release of a new version of this extension. Checks that the published TS plugin contains all changes, checks the dependencies and missing changelog entries, bumps the extension version, runs the `prepare-changelog` script, shortens and combines the changelog entries, and tests the production build and the package contents. Use this whenever the user wants to prepare, draft or check a release, a patch release or a new version of the extension, or asks whether everything is ready for publishing, even if they only mention one part like the changelog or the version bump.
---

# Prepare a release

The result is a working tree with everything the release pull request needs, and a report of what is left for the user. Don't commit, push, tag or publish anything (neither the extension nor the npm package of the TS plugin) unless the user asks.

Follow the order of the steps. The checks that can stop the release come first, because `prepare-changelog` deletes the entry files and refuses to run twice for the same version.

If a check can't run (e.g. no network access or a missing login), don't treat it as passed. Continue with the other steps where possible and list it in the report.

## 1. Check the starting point

- Run `git fetch origin main` and `git status --short`. The branch has to contain the current `origin/main`. If there are uncommitted changes to tracked files, ask the user whether they belong to the release.
- If the current branch is `main`, create a branch for the release once the version is known (step 4).
- Check that the CI passed for the latest commit of `main`, e.g. with `gh run list --branch main --limit 5`. If it failed or is still running, tell the user.
- Run `npm ci` in the root folder and in `tsPlugin` if the installed packages could differ from the lockfiles.

Find the commit of the last release. There are no Git tags for releases, so use the last commit that changed the version of the extension:

```sh
git log -1 --format='%H %s' -G'^    "version":' -- package.json
```

In the rest of this workflow, `<last-release>` stands for this commit. If its version was never published or the bump for this release was already merged, ask the user which commit to use.

## 2. Check the TS plugin

This is the most important check. The extension doesn't contain the code from `tsPlugin/`, but the published npm package `@zentryc5t/ts-plugin-for-bruno`. Without a new version of that package, changes to the plugin don't reach the users, although the changelog may announce them.

Files in `shared/` count as well, since the plugin bundles some of them. The script reads the bundled files from the source map, so build the plugin first:

```sh
npm run compile-ts-plugin && node .claude/skills/prepare-release/checkTsPlugin.mjs
npm view @zentryc5t/ts-plugin-for-bruno version
```

All of these have to be true:

- No bundled file changed since the last bump of the version in `tsPlugin/package.json`. Changes in the same commit as the bump are fine.
- No bundled file differs from the installed package. This finds changes that were added to a pull request after the package had been published from it.
- The version is the same in `tsPlugin/package.json`, `tsPlugin/package-lock.json`, the root `package-lock.json`, the installed package and on npm (latest).

Look at the diff of each reported file. Changes that can't affect the published package (e.g. only comments, or only `devDependencies` in `tsPlugin/package.json`) need no new version, but say so in the report.

If a new version is needed:

1. Bump it with `npm version <version> --no-git-tag-version` in `tsPlugin/` (a patch, unless the user wants something else), if it wasn't bumped since the last change.
2. **Stop and ask the user to publish the package.** Tell them which changes are missing in the published version. Don't continue with step 4 before it is published. Step 3 can be done in the meantime.
3. After that, run `npm install @zentryc5t/ts-plugin-for-bruno@<version>` in the root folder. Restore the version range in the root `package.json` if it changed, unless the major version is new. Then run the script again. If the bump is not committed yet, it still lists the changes since the previous bump. In this case, the comparison with the installed package is what counts.

If the user decides to release without the new plugin version, the changelog must not contain entries for changes that only take effect with it. Leave their files out of step 5 by moving them away before running the script and back afterwards.

## 3. Check the dependencies

- `npm audit --omit=dev` in the root folder and in `tsPlugin` must not report vulnerabilities, since these packages are shipped to users. If it does, propose a fix and ask before applying it.
- Run `npm outdated` in both folders and only report the result. Outdated packages don't block the release. Recommend updating them in a separate pull request that is merged before the release, since e.g. a new version of `webpack` can change the shipped bundles.
- Leave out the versions that `.github/dependabot.yml` ignores or that are still within its cooldown.

Don't run `npm update` or `npm audit fix`. They can raise `@types/vscode` above `engines.vscode`, which makes packaging fail.

## 4. Check the changelog entries and choose the version

Compare the commits since the last release with the files in `changelog.d/`:

```sh
git log --format='%h %s' <last-release>..HEAD
```

Look at the diff of each commit that could be noticeable for users. If an entry is missing according to the changelog conventions in `CONVENTIONS.md`, add it to `changelog.d/`. Also check that existing entries still describe what the code does. If a bug was introduced and fixed since the last release, it needs no entry.

Then determine the version, unless the user named one: a minor version if there are `*.feature.md` files, otherwise a patch version. Suggest a major version only for breaking changes, and ask the user first. Tell the user which version you chose and why.

If there are no entries at all, ask the user whether they really want to release.

## 5. Bump the version and update the changelog

```sh
npm run check-changelog
npm version <version> --no-git-tag-version
npm run prepare-changelog -- <version>
```

`npm version` updates `package.json` and `package-lock.json`. Skip it if the version was already bumped, but check that both files match.

Check the result of `prepare-changelog`:

- `CHANGELOG.md` starts with a section for the version with today's date, and older sections are unchanged (`git diff CHANGELOG.md` only shows added lines).
- Every entry from the deleted files is in the new section, under the right heading (`Features` or `Fixes / Maintenance`).
- `changelog.d/` only contains `README.md` (and entries that were left out on purpose).

Then review the new section as a whole, following the rules for entries in `AGENTS.md` and `CONVENTIONS.md`:

- Combine entries about the same feature or problem.
- Shorten entries that list details users don't need. One or two examples are enough.
- Put the entries that matter most to users first.
- Don't drop a change that users notice, and don't edit sections of released versions.

Show the user which entries you combined, shortened or removed, so that they can check it.

## 6. Test the build and the package

```sh
npm run lint && npm run check-types && npm run test
npm run test-ts-plugin-bundle
npm run test-e2e
npx --no-install vsce ls
```

- The first two lines can be skipped if the CI passed for the same code and only versions and the changelog changed since then.
- Always run the end-to-end tests. They use the production build, and minifying the bundles can cause errors that don't occur otherwise. Without a display, use `npm run test-e2e-headless`.
- `vsce` is not a dependency of this repository. If it isn't installed, don't install it, but ask the user to run the check.
- `vsce ls` has to list the bundles (`client/dist`, `server/dist`), the grammars, the TS plugin and the packages it needs from `node_modules`, but no sources, tests, source maps of the extension or local files. If there is a file that doesn't belong there, propose an addition to `.vscodeignore`. It also lists untracked files from the working tree, so check whether they would be there when the user publishes.
- If the end-to-end tests passed, the production build is up to date. If `vsce package` works in your environment, also create the package outside of the repository (`npx --no-install vsce package --out <temporary folder>`) and report its size.

If something fails, report it with the output. Don't fix bugs in the extension as part of the release without asking.

Run `npx prettier --write` for the files you edited by hand (e.g. `CHANGELOG.md`). Then run `npm run check-formatting`, even if you skipped other checks above, since the CI fails for unformatted files.

## 7. Report

Start with whether the release is ready, or what blocks it. Then list:

- the version and the reason for it
- the state of the TS plugin (versions, unpublished changes)
- the final changelog section, with the entries you combined, shortened, added or removed
- vulnerable and outdated dependencies
- the results of the tests and the package check
- checks that were skipped or could not run

End with the steps that are left for the user: reviewing and committing the changes, merging the pull request, and publishing the extension from the updated `main`. If the release is merged on a later day, the date in `CHANGELOG.md` has to be adjusted. Offer to draft the pull request description with the `pr-description` skill.
