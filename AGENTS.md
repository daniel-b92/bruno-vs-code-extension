# Instructions for AI agents

Before planning, changing or reviewing anything, read `CONVENTIONS.md` completely. It applies to all changes.

# Further guidelines

- For the setup, the project structure and the scripts for running the extension and tests, see `CONTRIBUTING.md`.
- Before adding dependencies, using restricted modules or APIs (e.g. for spawning processes or network access) or changing files that are checked by the security checks (e.g. allowlists in `.github/scripts/` or `eslint.config.ts`), read the section "Security checks" in `CONTRIBUTING.md`.

# Skills

The files below are step-by-step instructions for recurring tasks. If your tool doesn't load them as skills, read the file and follow it when the user asks for the task:

- Draft a GitHub issue: `.claude/skills/github-issue-description/SKILL.md`
- Draft a pull request description: `.claude/skills/pr-description/SKILL.md`
- Prepare the release of a new version of the extension: `.claude/skills/prepare-release/SKILL.md`
- Compare the definitions of Bruno's scripting API, dynamic variables and CLI options with the latest Bruno release: `.claude/skills/sync-bruno-definitions/SKILL.md`

# Planning

When writing an implementation plan for a change whose result depends on the context (e.g. which definition of a variable is used):

- Include a table of the expected behavior for all relevant combinations, e.g. where a variable is read (request, folder settings, collection settings, environment file, value of another variable) × where it is defined (incl. secret, disabled and duplicate definitions, and writes in scripts) × whether an environment is configured. Mark combinations that are out of scope explicitly.
- Derive the tests from the rows of that table.
- If several features show the same result (e.g. hovers and completions), plan one shared function that determines it, instead of separate logic per feature.

# Tests

- Ask before running the full mutation tests (`npm run test-mutation`), since they take about an hour. To check single files, use `npx stryker run --mutate <path>` instead, and tell the user beforehand what the run covers.

# Code reviews

When reviewing a branch:

- Read `issue-drafts/review-decisions-<branch>.md` first, if it exists (the folder is git-ignored; replace slashes in the branch name with `-`). Don't report findings again that were rejected or deferred there, unless there is new evidence. In that case, say what changed.
- Reproduce each finding about behavior (e.g. with a temporary test that is removed afterwards) or mark it as not reproduced.
- Label each finding as "new on this branch", "caused by an earlier fix on this branch" or "already there before this branch" (compare with the merge base with `origin/main`).
- Say clearly whether anything should block the merge. Only reproduced bugs that were introduced on the branch and that users would realistically run into should. Finding nothing is a valid result, so don't add minor findings to reach a certain number.
- Recommend a decision for every finding: fix, reject or create an issue. Recommend an issue for behavior that existed before the branch or that the plan or issue declares out of scope.
- Before recommending an issue for a finding, compare it with the titles of the open issues and pull requests (`gh issue list`, `gh pr list`), and read likely matches. If it is already covered, name the number instead of recommending a new issue.
- If the branch was already reviewed completely, suggest reviewing only the changes since then instead of the whole branch again.

When fixing review findings:

- Check the other places with the same logic (e.g. hovers and completions, both collection formats, all file types in which a variable can be read) and fix the cause in the shared code, instead of only the reported case.
- Don't extend the scope beyond the chosen findings. Mention further gaps instead of fixing them.
- Record the user's decision for each finding in `issue-drafts/review-decisions-<branch>.md` (fixed, rejected or deferred, with a short reason), including the findings that the user did not choose to fix. Also record the last commit that was reviewed completely.

# Changelog

- After finishing a change (and when reviewing a branch), check whether it needs a changelog entry according to the changelog conventions in `CONVENTIONS.md`, and if so, add it as a file in `changelog.d/` without being asked. Mention in the reply that the entry was added (or why none was needed).
- Keep entries concise: focus on the main user-facing point of the change and leave out details like exhaustive lists of affected APIs, keys, actions or edge cases (one or two examples are enough). Prefer a single bullet per change, and use sub-bullets only for genuinely separate aspects of a larger feature.
- Don't edit the entries of other changes or `CHANGELOG.md` itself, since this causes merge conflicts for other pull requests. The exception is preparing a release: after running `npm run prepare-changelog`, review all entries of the new version section and shorten or combine them as described above. Don't touch entries of versions that are already released.
