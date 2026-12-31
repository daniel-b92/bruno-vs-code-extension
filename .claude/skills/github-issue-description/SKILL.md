---
name: github-issue-description
description: Draft the title and description of a GitHub issue for a bug, a new feature, an enhancement or a technical task (refactoring, cleanup, tooling, test infrastructure) in this repository, ready to copy and paste into an issue the user creates manually on GitHub. Optionally also writes a markdown file with implementation details that the user can attach to the issue. Use this whenever the user wants to write, draft, prepare or formulate an issue, ticket, bug report, feature request or task description, or wants to "capture this idea for later" or "write this down as an issue", even if they don't say "GitHub".
---

# GitHub issue description

The user creates the issue on GitHub by hand. Your job is to give them text they can copy and paste without editing it: a title and a body, plus, if they want it, a separate markdown file with implementation details that they attach to the issue.

The issue is read by the maintainer later, often weeks after it was written, and possibly by an AI agent in a future session that is asked to implement or fix it. Write so that someone without the current conversation understands what is wanted and why.

## Workflow

### 1. Understand the request

Collect what is known from the user's message and the conversation so far. Then look at the code that is involved, so the description of the current state is correct rather than guessed. You need enough to:

- **Check the premise.** The user often writes from memory, so the request may already be (partly) implemented, or the problem may look different than they think. Check this before drafting anything, because an issue for something that already ships wastes everyone's time.
    - If nothing in the spirit of the request is left to do, tell the user where and how it works, and ask whether there is a gap left that they want an issue for, instead of drafting one.
    - If the literal request is done but related work in the same spirit remains, or only part of it is implemented, or the premise is out of date, narrow or reframe the issue to what is actually missing. Say so briefly (one or two sentences) before the code blocks.
    - For a bug, check whether it is already fixed (in the code and in the unreleased changelog entries in `changelog.d/`) and whether the behavior is actually intended. If it is intended, say why, and offer an enhancement issue instead.
- **Describe today's behavior and the scope accurately.** For most issues this doesn't need a full implementation plan (that belongs in the optional details file). The exception is sweep-type tasks ("remove all places where…", "migrate every…"): there, the list of affected places _is_ the scope, so search thoroughly up front.
- **Look at what the change touches.** Check which existing features the new behavior sits next to or interacts with (e.g. the actions the collection explorer offers for other items, or how a similar completion works for another function). You need this to propose scope options and ways of splitting the request in step 2, and to describe today's behavior correctly.
- **For a bug, find out where it comes from**, as far as that is possible without much effort: which feature and which code path are affected, and under which conditions it occurs (e.g. only in one collection format or one block type). This keeps the steps to reproduce minimal and correct. You don't need to confirm the exact cause for the issue itself.
- **Note the files and functions each change will probably touch**, including shared helpers. You need them to compare the request with existing issues and to decide what belongs in one issue (step 2). If you can't tell for one of them, say so instead of assuming that it is independent.

Decide which kind of issue it is:

- **Bug**: existing behavior doesn't work as intended (e.g. a wrong or missing diagnostic, a completion that doesn't show up, an error message, a crash).
- **Feature**: new functionality users of the extension can notice (e.g. a new diagnostic, completion, command or setting).
- **Enhancement**: a change to existing user-visible behavior that works as designed today.
- **Technical task**: no intended change in behavior, e.g. a refactoring, a cleanup, test infrastructure, build or tooling changes.

If the request is already implemented, or a reported bug turns out to be intended behavior, ask the user how to proceed instead of drafting an issue. Ask as described in "How to ask" below, and offer the gaps you found (or an enhancement issue) as options. Skip steps 2 to 5 until the user has answered.

#### Check for existing and related issues

Do this for every issue, before asking questions or drafting. With several issues, fetch the lists once and compare all of them, also with each other.

1. Fetch the open issues and pull requests:
    - `gh issue list --state open --limit 500 --json number,title,labels,assignees`
    - `gh pr list --state open --limit 100 --json number,title,body,files,isDraft`
2. Search the closed issues and merged pull requests for the main terms (`gh issue list --state closed --search "<terms>"`, `gh pr list --state merged --search "<terms>"`), since the local branch may be behind `main`. Also check `issue-drafts/` for drafts that were not created yet.
3. Read the candidates completely (`gh issue view <number> --comments`, `gh pr diff <number>`) before drawing a conclusion. Compare the cause and the affected code, not only the wording: the same cause can be reported with a different symptom, or for the other collection format.
4. Determine the status of each open candidate:
    - **In progress**: an open pull request refers to it (look for its number in the titles and bodies from step 1).
    - **Claimed**: it has an assignee, or someone asked in a comment to work on it, but there is no pull request yet.
    - **Free**: neither of these.

Then classify each match:

- **Duplicate** (same cause, or solved by the same fix): don't draft an issue. Name the existing issue and any pull request for it. If the new findings add something, offer a short comment for the existing issue instead.
- **Can be merged into an existing issue** (partly covered by it, or a small change to the same logic): see "Merging into an existing issue" below.
- **Should be done first** (the fix builds on it, or would have to be redone after it): draft the issue and name the prerequisite in the body, as described for several issues in step 4, but with its number.
- **Touches the same code** (same functions, or the same file in an open pull request), but independent: draft the issue and mention the number only if it helps the implementer. Sharing a large file alone is not worth mentioning.

Before the drafts, show the matches in a short table (issue, match, status of the match, type, consequence), or say in one line that nothing related was found. If GitHub can't be reached, say that the check was not done instead of skipping it silently.

#### Merging into an existing issue

Prefer extending an existing issue over creating a new one if all of these apply:

- Both change the same logic, so one pull request would naturally cover both, and two would probably conflict.
- The issue barely gets more complex: a few more lines in the description (e.g. another example and an acceptance criterion), no new design decision, and no further feature area.
- The issue keeps its label for new contributors, if it has one (see "Recommending a label for new contributors" in step 4).

What to recommend also depends on the status of the existing issue:

- **Free**: recommend extending it.
- **Claimed**: someone may already be working with the current description. Recommend extending it only if the addition is tiny, and draft a short comment that tells the person about it. Otherwise, recommend a separate issue.
- **In progress**: don't extend it, since that changes the scope of a pull request that is already written. Recommend a separate issue to start after the pull request is merged. If the pull request itself causes the problem, suggest a review comment on it instead.
- **Closed**: never extend it. Draft a new issue and mention the number.

Extending an issue is the user's decision, so offer it as an option in step 2, with a new issue as the alternative. Name the number, title and status of the existing issue and what would be added.

### 2. Clarify decisions with the user

Before drafting, list the decisions the issue would otherwise make on the user's behalf, and ask the user about them. Don't decide these yourself, even when one option looks obvious. The user often has a picture of the result that differs from yours, and a draft built on a wrong decision has to be rewritten.

Ask about:

- **The goal**, if it is unclear: you can't tell what should be different afterwards, or for a bug, what goes wrong.
- **Design of user-visible behavior**, whenever there is more than one reasonable option. Examples:
    - where and how something appears: nested or at the top level of the collection explorer, icons, labels
    - what a hover shows
    - the wording and severity of a diagnostic
    - when a completion is triggered
- **Scope**: which parts of the request and which related features are included, and which are left for a separate issue. Propose candidates you found in step 1, such as existing actions or features the new behavior could also support, and let the user pick. Only put something under "Out of scope" when the user decided to exclude it.
- **Merging into an existing issue**, when step 1 found one that is suitable.
- **Combining several requests or findings into fewer issues**, when they belong together (see "Deciding what goes into one issue" below), but the user listed them separately. Name which ones you would combine and why.
- **Splitting into several issues**, when you found a sensible split (see "Deciding what goes into one issue" below). Offer the split, with a title per issue and the label for new contributors you would recommend for each part, as one option and a single issue as another. If two splits are both sensible, offer both. If one part only makes sense after another, say so in the options.
- **Edge cases where the answer is a matter of preference rather than correctness.** For example, is a missing folder hidden or shown with a warning? Is an item shared by several collections shown once or once per collection?

Don't ask about:

- what the user already said
- what follows from the code or from the conventions in `CONVENTIONS.md`, e.g. that both collection formats are supported
- implementation details, which go into the details file if anywhere

How to ask:

- Use the AskUserQuestion tool if available. If there is no such tool, ask in the chat instead: number the questions and their options, put the recommended option first, and wait for the answer before you continue.
    - Offer 2 to 4 concrete options per question. Put the one you recommend first and mark it "(Recommended)". Describe the trade-off of each option in a short description.
    - For layout or design choices, use the `preview` field of the tool (or, in the chat, a code block per option) to show a small ASCII mockup, e.g. the explorer tree, or a snippet with the hover or the diagnostic, so the options can be compared side by side.
    - For scope questions where several items can be included independently, use `multiSelect` of the tool (or, in the chat, let the user pick several options).
- One call takes up to 4 questions. Ask the decisions that shape the issue most first. If more decisions that matter remain, ask a second round after the answers come in. Small points can go under "Open questions" (for a bug, under "Additional context") with an assumption.
- Make each question understandable on its own, since the dialog may hide your earlier text. Name the feature and, if needed, what you found in the code.
- If there is nothing to decide, skip this step and draft directly. Examples are a bug with clear expected behavior, or a request where the user already specified everything.

#### Deciding what goes into one issue

Aim for issues that are small enough for new contributors, but that different people can work on at the same time without merge conflicts. Do this in three steps, before asking the user.

**1. Combine what belongs together.** If there are several requests or findings, start with the code they change, not with the symptoms. Put those that change the same functions or the same piece of logic into one issue, even if users notice them in different places. Two bugs in the same parsing function are one issue with two examples, not two issues. Don't combine things only because they are in the same large file or the same feature area.

**2. Split what is too large.** Unless the result is already small, think about several ways to split it, not only the first one that comes to mind. Common cuts are:

- by language feature, e.g. the completion first, and the diagnostic or the hover for the same thing in a later issue
- by item type or context, e.g. requests first, folders and collections later
- by collection format, if the two formats need clearly different code (not if shared code handles both anyway)
- a preparatory refactoring or test-infrastructure task, with the feature on top of it in a second issue
- the core behavior first, optional extensions later (e.g. a quick fix for a new diagnostic)

Keep a split only if each part is worth merging and releasing on its own: it doesn't leave users with half-finished behavior, and it isn't so small that a separate issue and pull request cost more than they are worth. If no split meets this, don't propose one.

**3. Check each pair of the new issues for parallel work.** Compare the files and functions they will probably touch, and ask: if two people started today, would the second pull request run into conflicts, or have to redo part of its work?

- **No**: they change different files, or clearly separate places in the same file. New tests in the same test file and changelog entries (one file per change) don't count as conflicts.
- **Yes**: they change the same functions, the same types or signatures, or the same few lines (e.g. one `switch` or registration list). Then, in this order:
    1. Combine them, if the result still qualifies for the same label for new contributors, or if none of them qualified anyway and the result stays manageable.
    2. Cut differently, so that the shared code is changed in only one of the issues.
    3. Keep them separate, but define an order: name the issue that comes first in the body of the later one (see step 4). Until the first one is done, the later one gets no label for new contributors.

If you propose more than one new issue, show the result in a short table before asking (issue, files and functions, can be done in parallel with). Also include it in short form in the question, since the dialog may hide the table.

Among the ways that pass this check, prefer those that produce issues for new contributors. If a split yields at least one issue that qualifies for `good first issue` or `good second issue` (see "Recommending a label for new contributors" in step 4), recommend it over a single issue and over splits that yield none. Don't split further only to get more labeled issues: fewer issues that are independent of each other are better than many that touch the same code. Say in the option's description which parts would get which label. If the single issue already qualifies for `good first issue`, there is no need to split for this reason.

Only issues that change code, or at least tests, count as suitable for new contributors. A part that only documents or investigates something (e.g. "Document the supported variables" or "Find out why the cache isn't updated") doesn't make a split preferable, even if a newcomer could do it.

### 3. Draft the issue

Read the repository's issue template for the kind of issue and use its structure:

- Bug: `.github/ISSUE_TEMPLATE/bug-report.md`
- Feature or enhancement: `.github/ISSUE_TEMPLATE/feature-or-enhancement.md`
- Technical task: `.github/ISSUE_TEMPLATE/technical-task.md`

The templates are the single source of truth for the sections, so the issues you draft look the same as ones written by hand from the template. Use the headings in their order. The only exception is the "Where to start" section for issues for new contributors (see below). The frontmatter (`name`, `labels`, ...) is not part of the body. The HTML comments are hints for you: follow them, then remove them, together with optional sections that don't apply and empty placeholders like a bare `- [ ]`.

Guidelines:

- **Title**: short and specific. For a feature, an enhancement or a technical task, describe the outcome, e.g. "Add completions for request paths in `bru.runRequest`" or "Move format-independent parsing utilities to `shared/fileParsing/external/shared/`". For a bug, describe the faulty behavior, e.g. "Diagnostics are shown at the wrong line in `.bru` files with CRLF line endings". No prefixes like "Feature:" or "Bug:" (labels do that job).
- **What and why, not how**: the body describes the problem, the desired result and how to tell it's done. Implementation steps go into the details file. For a technical task, naming the modules or folders involved is fine, because they are the subject of the task. The "Where to start" section is the exception: it points to code, but it still doesn't give a step-by-step plan.
- **Code references**: use paths in backticks (`server/src/...`), not markdown links. Relative links don't resolve in a GitHub issue.
- **Keep it short**: as short as it can be while staying understandable; a small enhancement may need only a few lines per section. Don't fill sections with "None".
- **Decisions come from the user**: proposed behavior, acceptance criteria and "Out of scope" reflect the user's answers from step 2, not your own choices.
- **Open questions** (for a bug, under "Additional context"): only for points the user deliberately left open, or for small details that were not worth asking about. Give each one with the assumption you made. If the list gets long, step 2 asked too little: ask about the important points instead of listing them.
- **Don't repeat the details file**: if there will be one, keep risks and testing in the issue to a line each and leave the specifics to the file, so the two don't drift apart. For sweep-type tasks, list the affected files in the issue's scope (grouped if that helps), and leave the functions and what changes in each to the details file. Without a details file, name the functions in the issue.

For a bug report, also:

- **Steps to reproduce**: give the smallest setup that shows the problem, with the contents of the affected `.bru` or `yaml` files inline (shortened to what matters) and where they are located in the collection.
- **Environment**: fill in only what is known from the conversation and remove the other lines. Don't guess versions.
- **Cause**: if you found the likely cause in step 1, mention it in one line under "Additional context" (e.g. the function involved), marked as suspected if you didn't confirm it. If the issue gets a "Where to start" section, put the line there instead. The analysis itself goes into the details file.

#### "Where to start" for issues for new contributors

Decide on the label recommendation (see "Recommending a label for new contributors" in step 4) before drafting. If you recommend `good first issue` or `good second issue`, add a section `## Where to start`. It is not in the templates, so place it:

- for a feature, an enhancement or a technical task, after "Acceptance criteria"
- for a bug, after "Actual behavior"

The section gives someone who doesn't know the codebase the entry points, so they don't have to search for them. Write a short bullet list, usually 3 to 6 bullets, that covers what applies:

- **Where the change goes**: the file and the function, handler or registration that is changed or extended. Also say if something is missing entirely (e.g. "The language server has no document symbol provider yet. It needs `documentSymbolProvider: true` in the capabilities returned by `connection.onInitialize` in `server/src/server.ts`").
- **What to build on**: existing functions that provide the data that is needed (e.g. a parsing utility and what it returns), and a similar feature that shows the pattern to follow.
- **Where new code goes**, if it is a new file or folder, following the conventions in `CONVENTIONS.md`.
- **Tests**: the test level from "Test levels" in `CONVENTIONS.md` and the helpers to use (e.g. `createCollectionWithItems` from `shared/_testingUtils`).
- **Changelog**: whether an entry in `changelog.d/` is needed, and of which type (`.feature.md` or `.fix.md`).

Rules for the section:

- Name only files, functions and types you checked in the code. Use names, not line numbers, and paths in backticks.
- Give pointers, not a step-by-step plan, so the contributor still works out the solution. If there is a details file, it holds the plan, and the section stays as it is.
- If the label recommendation changes in a revision, add or remove the section accordingly.

### 4. Present the issue for copying

Show the title and the body in two separate code blocks, so each can be copied with one click:

- The title in a plain code block (one line).
- The body in a code block fenced with four backticks (` ````markdown `), because the body itself may contain code blocks with three backticks, which would otherwise end the outer block early. This is about your chat reply; don't save the issue body to a file (a formatter may rewrite the fences there).

After the code blocks, add one line saying which template to choose under "New issue" on GitHub ("Bug report", "Feature or enhancement" or "Technical task"), since the template sets the labels, and that the prefilled body should be replaced with the copied one. Add a second line with your recommendation on the labels for new contributors (see below). Apart from that, a possible short note on a reframed premise and the result of the check for related issues before the blocks (see step 1), and the additions described below for several issues, extended issues and revisions, don't add commentary between or inside the blocks: anything inside them ends up in the issue.

#### Recommending a label for new contributors

There are two labels for issues that suit new contributors:

- `good first issue`: for someone making their first contribution to this repository.
- `good second issue`: for a contributor who has finished one or two small issues here. They know the setup, the project structure, the checks and the test helpers, but not yet the deeper internals.

The templates set neither label, so the user adds it by hand. For every issue you draft, recommend in one line which of the two labels to add, if any, with the main reason in a few words. Recommend at most one: check `good first issue` first, and if you recommend `good second issue`, say briefly why it is not a first issue. If you recommend either label, the body has a "Where to start" section (see step 3). Examples:

- "Label: `good first issue`, a single option in an existing dialog, following the pattern of the existing ones."
- "Label: `good second issue`, a completion and a diagnostic for the same function, each following existing ones; too many files for a first issue."
- "Label: none, depends on the issue '<title>' and changes the drag-and-drop logic."

Both labels require all of these:

- The issue changes code, or at least tests. An issue that only documents or investigates something never gets either label, however easy it is.
- No design decision is left open. Open questions only cover details whose assumption is fine either way.
- The issue doesn't depend on another issue that isn't done yet, and doesn't have to wait for one (or for an open pull request) to avoid merge conflicts.
- It doesn't add dependencies, use restricted modules or APIs, change files checked by the security checks (see "Security checks" in `CONTRIBUTING.md`), or introduce a webview.

`good first issue` additionally requires:

- The scope is small and clearly defined: one feature area and a handful of files.
- Similar code already exists that shows the pattern to follow (e.g. a comparable diagnostic, completion or command), and the change can be covered by unit or handler-level tests.
- It doesn't require an understanding of cross-cutting internals, such as the collection cache and its syncing with the file system, sequence normalization, the drag-and-drop logic of the collection explorer, or how test runs are orchestrated.

`good second issue` allows more, but still requires:

- The scope is clearly defined. It may span more files, two related feature areas (e.g. a completion and a diagnostic for the same thing) or both `client` and `server`.
- Existing code shows at least part of the pattern. The contributor may need to add a new helper, extend a shared utility or write tests at another level (e.g. file system or grammar tests), but not design a new mechanism.
- It may use the cross-cutting internals listed above through their existing interfaces (e.g. read items from the collection cache), but doesn't change how they work.

If an issue doesn't qualify, but a small, self-contained part of it would, and the user chose not to split it off in step 2, you may say so in the same line (e.g. "none, but adding the `--insecure` flag alone would be a good first issue"). Recommend the labels sparingly: a newcomer who gets stuck on a mislabeled issue is worse off than one who finds no labeled issue.

Writing an issue changes no code, so the changelog rule from `AGENTS.md` doesn't apply to this reply.

If there are several new issues:

- Show the title and body of each issue as described above, one issue after the other, with a short heading per issue outside the code blocks and the label recommendation for each issue after its blocks. Put an issue that others depend on first.
- The issue numbers aren't known yet. Where one issue depends on another, refer to the other by its title in the body. For a part that was split off, use the "Out of scope" section if the template has one ("Covered by the issue '<title>'"). For a prerequisite, say so in the "Motivation" section ("Depends on the issue '<title>'"), or under "Additional context" for a bug. Tell the user they can replace the title with the issue number after creating the issues.
- If an issue should only wait for another one to avoid merge conflicts, say so in the same place ("Should be started after the issue '<title>', since both change `<function>`").
- Each issue must be understandable on its own, without the others.
- After the last issue, say in one or two lines which issues can be worked on in parallel and which have to wait. If an issue only lacks a label because it has to wait, name the label it can get afterwards.

If the user chose to extend an existing issue:

- Show the complete new body (from `gh issue view <number> --json body`, with the additions) in a code block as described above, so it can replace the old one. Show the title only if it has to change. Before the blocks, link the issue and say in one line what was added.
- Keep the existing text, including links to attached files, and add to the matching sections instead of rewriting them. If someone other than the user wrote the issue, draft a comment with the addition instead, unless the user prefers to edit the body.
- Instead of the template line, say whether the labels of the issue still fit. If it has an attached file with implementation details, mention that the file doesn't cover the addition.
- Skip the offer in step 5, unless there are also new issues.

When the user asks for changes to the draft:

- Show the complete title and body again, not only the changed section, so they can still be copied with one click. Before the blocks, say in one line what changed. After them, repeat the label recommendation, updated if the change affects it.
- A change request often shows that you made a decision on your own. If so, check whether other parts of the draft rest on similar decisions the user wasn't asked about, and ask about them (as in step 2) before redrafting.

### 5. Offer the implementation-details file

Unless the user already said whether they want one, ask once, right after presenting the first draft, whether you should also write an implementation-details file to attach to the issue. Ask it as described in "How to ask" above. If the user moves on to revisions without answering, don't repeat the question after every revision. Offer it once more in a single line when the user says the draft is final. If they decline, you are done.

If they accept, write it to `issue-drafts/<slug>-implementation.md` in the repository root, where `<slug>` is a short kebab-case version of the title. With several issues, write one file per issue. The folder is ignored by git (check that `.gitignore` still contains `issue-drafts/`, and add it if not). Then:

- Give the user the file's path.
- Give them a short snippet to append to the issue body, in its own code block:

    ```markdown
    ## Implementation notes

    See the attached file.
    ```

    and tell them to drag the file into the issue editor below this heading (GitHub accepts `.md` attachments and inserts a link to the file).

### Contents of the implementation-details file

This file is for whoever implements the issue, quite possibly an AI agent in a later session. It is attached to the issue and read on its own, outside the repository, so make it self-contained and give paths relative to the repository root in backticks (again no markdown links).

Investigate the code more thoroughly here than for the issue itself: name the actual files, functions and types involved, and check that they exist. Use names rather than line numbers, because line numbers go stale quickly.

Suggested structure (leave out sections that don't apply):

```markdown
# Implementation notes: <issue title>

## Current state

How the relevant code works today: entry points, data flow, the files and symbols involved.

## Cause

Only for a bug: where and why the code goes wrong. Say whether you confirmed it (e.g. with a failing test) or whether it is suspected.

## Proposed approach

The intended solution, step by step. Mention where new code should go, following the conventions in `CONVENTIONS.md` (e.g. the location of parsing utilities, handling both collection formats explicitly).

## Affected files

- `path/to/file.ts`: what changes there

## Alternatives considered

Other approaches and why they were not chosen.

## Testing

Which tests to add or extend (for a bug, a test that fails without the fix), and which existing helpers in `shared/_testingUtils/` can be reused.

## Changelog

Whether the change will need an entry in `changelog.d/` (one line; the implementer writes the entry itself, following `CONVENTIONS.md`).

## Risks and open points
```

## Example

User: "Write an issue for adding hovers for request paths in `bru.runRequest`."

After looking at how `bru.runRequest` calls are currently handled, the agent asks two questions:

1. What should the hover show? The options are the request name only, or name, method and URL, each with a preview of the hover.
2. Should paths that don't refer to a request also be reported as a diagnostic, or should that be a separate issue?

The user picks name, method and URL, and a separate issue. The reply then contains:

```
Show hovers for request paths in `bru.runRequest`
```

````markdown
## Summary

Show a hover for the request path passed to `bru.runRequest` in scripts, with the name, method and URL of the referenced request.

## Motivation

`bru.runRequest("folder/request")` refers to another request by its path. Today, there is no way to check which request is meant without opening the file, and a typo only shows up at runtime.

## Proposed behavior

Hovering over the path argument shows the request's name, method and URL:

```js
await bru.runRequest("users/get-user");
//                    ^ hover: GET {{baseUrl}}/users/:id (get-user)
```

This works in `.bru` files and in `yaml` collections.

## Acceptance criteria

- [ ] Hovering over an existing request path shows name, method and URL
- [ ] No hover is shown for paths that don't refer to a request
- [ ] Works for both collection formats

## Where to start

- Hovers are handled by `handleHoverRequest` in `server/src/bruFiles/hover/` and in `server/src/yamlFiles/hover/`. Within code blocks, they currently only show hovers for variables, via `getHoverForVariableInCodeSection` in `server/src/shared/variables/`.
- `getRunRequestPathLiterals` in `shared/fileParsing/external/shared/codeBlocks/getRunRequestPathLiterals.ts` returns the path literals of all `bru.runRequest` calls in a file, with their ranges. The collection explorer already uses it to update the paths when a request is moved.
- Tests: handler-level tests with `requestHover` from `server/src/shared/_testingUtils/languageRequestTestUtils.ts` (see "Test levels" in `CONVENTIONS.md`).
- Add a changelog entry as a `.feature.md` file in `changelog.d/` (see "Changelog" in `CONVENTIONS.md`).

## Out of scope

- Reporting paths that don't refer to a request as a diagnostic (separate issue)
````

Choose the "Feature or enhancement" template on GitHub and replace its prefilled body with the one above.

Label: `good first issue`, a single hover provider following the existing hovers, with no open design decisions.
