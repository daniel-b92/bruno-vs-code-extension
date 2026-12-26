## [2.6.0] (2026-12-26)

### Features

- Show a run icon in the gutter of open request files, so that a single request can be run directly from the editor (also via `Test: Run Test at Cursor`).
- Show failed requests in the Test Explorer as a structured message, which lists the failed assertions and tests first and highlights the request and response bodies. Failed tests of pre-request and post-response scripts are now reported as well.

### Fixes / Maintenance

- Fix dragging a folder into another folder whose name starts with the same text (e.g. `users` into `users-admin`) in the collection explorer.
- Fix an issue that caused files created while the collections were being loaded (e.g. right after a restart of the language server) to be missing from the collection explorer and the language features. This also applies to the global environments and the `.env` file of Bruno workspaces.
- Improve the loading time of the test tree for large collections, so that it no longer blocks the extension for several seconds.
- Fix Typescript errors about Bruno's runtime functions (e.g. `bru.setEnvVar`) that contained a link to a file that doesn't exist.
- Preserve request names containing `.bru` or `.yml` when renaming, pasting or duplicating requests.
- Fix an issue that caused changes of a collection's `bruno.json`, `opencollection.yml`, root folder settings or `.env` file, or of a `workspace.yml`, to be missed if they happened while the collections were being loaded.
- Link the collection or folder script of a failed test in the details of a failed request, as well as the script that has caused a script error.
- Fix parsing and highlighting of single-line triple-quoted `@description` annotations in `.bru` dictionary blocks.
- Fix Typescript errors and faded out keys in Yaml files with other extensions than `.yml` and `.yaml` (e.g. `.cff` or `.eyaml`), and in files with uppercase letters in the extension (e.g. `.BRU`).
- Fix folding and highlighting of occurrences in Yaml files that stopped working once the Typescript features of VS Code were active.

## [2.5.1] (2026-12-20)

### Fixes / Maintenance

- Show the colors of the Bruno CLI in the output of test runs, so that failed tests, assertions and requests are highlighted in red.
- Fix loading collections whose environment files contain an empty `vars:secret` block, and accept a trailing comma or blank lines in `vars:secret` blocks without reporting an error.
- Fix TypeScript features (e.g. completions) in `.bru` files with repeated blocks (e.g. a second `tests` block) or with unbalanced brackets in a previous block.
- Refresh the collection explorer and the test explorer without restarting the language server, and fix an issue that caused a refresh in one explorer not to update the other one and the TypeScript plugin configuration.
- Detect collections consistently in all parts of the extension: a `bruno.json` needs the type `collection` and an `opencollection.yml` needs the top-level key `opencollection`. Other files with these names no longer count as collection roots.

## [2.5.0] (2026-12-13)

### Features

- Add completions and hovers for request, folder and collection variables in `{{...}}`, with the hover showing which definition Bruno uses.
- Add completions and hovers for `bru.*` variable calls (e.g. `bru.getVar("x")`) in assertions and post-response variables.
- Show the inherited auth in a hover on `inherit`.
- Show `.bru` blocks and their entries in the Outline, breadcrumbs and Go to Symbol in Editor.

### Fixes / Maintenance

- Show the secret variables of collection environments in completions and hovers.
- Fix missing information in variable hovers and completions, e.g. usages in pre-request variables or values set in post-response scripts.
- Fix issues in `.bru` dictionary blocks with colons in `@description` annotations (e.g. URLs) and with whitespace before the colon (e.g. `host : x`).
- No longer treat `{{...}}` in post-response variable values as variables, since Bruno evaluates these values as expressions.
- No longer suggest a variable within its own value in environment files.

## [2.4.0] (2026-12-06)

### Features

- Add completions, warnings with quick fixes and operator highlighting for assertions in `assert` blocks of `.bru` files, and completions for assertion expressions in Yaml files.
- Add completions and hovers for variable names in `bru.getCollectionVar`, `bru.setCollectionVar` and related functions (also in JS files within a collection). `bru.getFolderVar` no longer offers the variables of the collection settings.
- Add completions and hovers for the keys of the `.env` file in the collection root and in the Bruno workspace folder, for `{{process.env.KEY}}` and `bru.getProcessEnv("KEY")` (also in JS files). Changes to the file apply without reloading the window, and values are never shown.
- Add completions and hovers for the global environment variables of Bruno workspaces, for `{{var}}` and `bru.getGlobalEnvVar("var")` (also in JS files).
- Add completions and hovers for OAuth2 token variables (`{{$oauth2.<id>.access_token}}`, `bru.getOauth2CredentialVar(...)`, `bru.resetOauth2Credential(...)`), based on the token IDs of the OAuth2 configs in the collection (also in JS files).

### Fixes / Maintenance

- Fix highlighting of one-character keys (e.g. `a: b`) in `.bru` dictionary blocks and of one-character names in `vars:secret` blocks.
- Fix a false warning about duplicate keys if the same expression is asserted multiple times in an `assert` block (e.g. `res.status: gte 200` and `res.status: lt 300`). Only identical assertions are reported now.
- Fix a false error for the assertion operator `notContains` in Yaml files, which was only accepted in lowercase (`notcontains`) before.
- Highlight variable references (e.g. `{{token}}`) in Yaml files also outside of JSON content, e.g. in `text` bodies, GraphQL queries and header values.
- Highlight variable references (e.g. `{{token}}`) in `.bru` files also in dictionary blocks like `headers`, in `example` blocks and in bodies other than `body:json` (e.g. `body:text`).
- Fix an issue that caused the highlighting of a `body:json` block to leak into the following blocks if a variable reference is directly followed by a closing brace (e.g. `{"a": {{token}}}`).
- Fix an issue that caused the wrong items to be marked as failed after running a folder or collection (e.g. a passing folder `user` next to a failing folder `users`).
- Fix an issue that caused a test run to break if the JSON report of the Bruno CLI does not contain any results.
- Fix an issue that caused read-only variables like `{{$guid}}` or `{{process.env.KEY}}` used in other files to be suggested as variable names in `bru.setVar("` and similar functions.

## [2.3.0] (2026-11-28)

### Features

- Show the folders configured in `additionalContextRoots` (in `bruno.json` or `opencollection.yml`) as top-level nodes in the collection explorer, with support for generic file actions.
- Add the setting `bru-as-code.prefixNamesWithSequence` (disabled by default) for prefixing file and folder names with their sequence (e.g. `00010_get-token.bru`), so that they are listed in execution order.
    - The collection explorer keeps the prefixes in sync when items are created, moved, renamed, deleted or their sequences are normalized.
    - Show a warning with a quick fix on the `seq` value of files whose name does not match their sequence.
    - Add the action "Remove sequence prefixes" to the context menu of collections and folders.
- Show a one-time hint about gaps between sequences, when inserting or moving an item in the collection explorer changes the sequences of at least 3 other items.

### Fixes / Maintenance

- Offer to save the step chosen in "Normalize sequences" as `bru-as-code.sequenceStep` in the workspace settings, if it differs from the configured one.
- Keep the position of the replaced item (its `seq`) when overwriting a folder via drag and drop, or a request or app file by dropping or pasting onto it.
- Reject empty names for requests and names with a path separator for any item when creating or renaming them in the collection explorer.
- Fix the type definitions of the Bruno scripting API (compared with Bruno v4.4.0), so that hovers and completions are correct and no false errors are shown for valid calls (e.g. for `headerList.has` and the cookie jar).
- Show an info message (once per session, can be disabled via `bru-as-code.informAboutTypescript7`) when the Typescript 7 language server is used, since it does not support Javascript intellisense in Bruno files yet.
- Insert the flow-specific keys of an `oauth2` auth in Yaml files when selecting a completion for its `flow`.
- Show a warning with a quick fix for keys of an `oauth2` auth in Yaml files that Bruno ignores for the selected `flow`.
- Fix false errors about duplicate sequences after renaming, moving, creating or deleting requests and folders.
- Fix an issue that caused moving an item via drag-and-drop in the collection explorer to fail after confirming to overwrite an existing item.
- Fix remaining folders not being renumbered after deleting a folder when `bru-as-code.renumberSequencesAutomatically` is enabled.
- Show a clear error message when moving a folder before or after another one fails because a folder with the same name already exists there.
- Fix the sequence of an app file not being adjusted when moving it to another folder via drag and drop.
- Fix the sequences of other requests and app files being shifted when moving a file without a sequence onto them.
- Fix issues with the sequence `0` (Bru collections), e.g. a folder keeping it when moved into another folder or duplicated, or being sorted like one without a sequence.

## [2.2.0] (2026-11-19)

### Features

- Add a configurable, recursive sequence normalization action to the collection explorer. The preselected step can be set via the new setting `bru-as-code.sequenceStep`. The step is also used for items that are added at the end of a folder (e.g. new or duplicated requests and folders) and when sequences are renumbered automatically.
- Keep the existing sequences (`seq`) of other requests and folders when inserting, moving or deleting items in the collection explorer, instead of renumbering the whole folder to 1, 2, 3, ... This avoids unnecessary file changes.
    - A new or moved item gets a free sequence between its neighbors (e.g. 15 between 10 and 20). Only if there is none, the directly consecutive following items are shifted by 1, up to the next gap.
    - Items that are appended to the end of a folder get the highest sequence plus the configured step, and deleting or moving an item out of a folder does not change the sequences of the remaining items.
    - This changes the default behavior. The previous behavior can be restored by enabling the new setting `bru-as-code.renumberSequencesAutomatically`.
- Add completions and hovers for Bruno's built-in dynamic variables (e.g. `{{$guid}}`, `{{$timestamp}}`, `{{$randomEmail}}`) in all sections with variable support, in `.bru` and `yaml` collection files. The completions are offered once `{{$` is typed, the hover shows the description and an example value.
- Update the paths of `bru.runRequest` calls in the same collection (in request files, `folder.bru` / `folder.yml`, `collection.bru` / `opencollection.yml` and `.js` files) when renaming a request or folder, or moving it via drag-and-drop in the collection explorer. Only string literal paths are updated, and the changes can be undone together with the rename.

### Fixes / Maintenance

- Fix an issue that caused the folder settings file (`folder.bru` / `folder.yml`) of a folder to be overwritten with a copy of the target folder's settings, when dragging the folder before or after another folder in the collection explorer. Now only the sequence of the moved folder is changed. If the folder has no sequence yet, it is added to its settings file (or a minimal settings file is created). Before, moving the folder to a different parent folder also re-created the folder at its old location.
- Fix an issue that caused completions and hovers to treat the variables of `vars:post-response` blocks (and `set-variable` actions in Yaml files) as request or folder variables. They are now treated as runtime variables, like variables set via `bru.setVar`: They are offered for `bru.getVar` and `{{...}}` (also in the post-response script of the same file), and the hover lists the places where they are read. This also applies to `vars:post-response` blocks in folder and collection settings files, where the hover now also lists the reads in the requests within the folder.
- Fix an issue that caused the variables of `vars:pre-request` blocks (and `variables` in Yaml files) to not be offered for `bru.getRequestVar` / `bru.getFolderVar` in post-response scripts, and to not be listed in the hover for these variables (also for reads in tests and gRPC scripts).
- Add variable-name completions and hovers for `bru.hasEnvVar`, `bru.hasVar`, `bru.hasGlobalEnvVar` and `bru.deleteGlobalEnvVar` in Bru and Yaml scripts, and for `bru.hasEnvVar` in standalone JS files. Include reads and deletions in the reference hovers for variables set elsewhere, but only reads in write completions.

## [2.1.1] (2026-11-13)

### Fixes / Maintenance

- Insert the grant type-specific mandatory fields of an `auth:oauth2` block when selecting a completion for the `grant_type` field, so that no missing-keys error appears afterwards.
- Mark the `flow` key of an `oauth2` auth in Yaml files as mandatory in the completions and hovers. A missing `flow` is now reported as an error instead of a warning.
- Fix an issue that caused deleted, renamed or moved folders and deleted collections to stay in the test explorer, and that left empty parent folders in the test explorer after their last test was removed.
- Fix an issue that caused a newly added `folder.bru` or `folder.yml` file to be ignored for the sequence and tags of its folder in the test explorer until the file was edited or refreshed.
- Fix an issue that could cause a folder or collection to lose its children in the test explorer after changes that did not affect its sequence or tags (e.g. selecting an environment).
- Fix an issue that caused continuous test runs to also be triggered by changes in folders whose names start with the name of a watched folder, and stop watching tests whose folder was deleted.
- Fix an issue on Windows that could leave items in the test explorer after deleting a folder when the drive letter in its path was lower case.
- Reduce the size of the extension package by no longer bundling duplicated dependencies, source maps and the Typescript compiler. The Typescript plugin now uses the Typescript version of the Typescript server (also for workspace versions) instead of its own copy.

## [2.1.0] (2026-11-06)

### Features

- Add intellisense for runtime variables used in `bru.deleteVar` inbuilt functions (Hover and Completions), like for `bru.getVar`.
- Show dedicated icons in the collection explorer for request files, folder settings files (`folder.bru`/`folder.yml`), collection settings files (`collection.bru`/`opencollection.yml` and `bruno.json`), environment files and app files. All other files and folders keep the icons of the active file icon theme.

### Fixes / Maintenance

- Mark completions for `bru.setEnvVar` and `bru.deleteEnvVar` with `⚠ Env` / `⚠ Delete Env` and describe deletions correctly ("Will delete" instead of "Will overwrite") in the warning for persistent environment variables.
- Fix an issue that caused completions and hovers for `bru.deleteEnvVar` to be searched in the wrong script sections (later instead of earlier ones).
- Fix an issue that caused standalone JS files to show completions and hovers with environment variables for functions that do not use them (e.g. `bru.getVar` or `bru.setVar`).
- Fix an issue that caused files in folders named `environments` outside of the collection root (and the root file of a collection located in a folder named `environments`) to be treated as environment files. This also affects the confirmation dialogs when inserting files into such folders and the diagnostics for unrecognized Yaml files in them.

## [2.0.1] (2026-11-02)

### Fixes / Maintenance

- Fix an uncaught `Channel has been closed` error in the extension host when refreshing the collection explorer (which restarts the language server). Also fix the language server not shutting down cleanly on a restart: it crashed or was killed after a timeout.
- Replace the extension icon with a new square icon that stays recognizable at small sizes.
- Fix an issue that prevented obsolete `__temp_bru_reference.js` files from being deleted in remote setups (e.g. WSL or SSH), and caused a warning for every collection there. If moving a file to the trash is not supported, it is now deleted permanently.

## [2.0.0] (2026-10-31)

### Breaking changes

- Stop saving HTML test reports to the workspace by default: `bru-as-code.htmlReportPath` is now empty by default (previously `results.html`). Set it explicitly to keep saving reports. An invalid path no longer falls back to a location next to the collection.
- Replace the setting `bru-as-code.alwaysShowHtmlReport` with `bru-as-code.showHtmlReport` (`always`, `onFailure` or `never`). By default, the HTML report is now only shown when tests failed. `alwaysShowHtmlReport: true` is still treated as `always`.
- Always enable support for collections in the `yaml` format (`opencollection.yml`). The settings `bru-as-code.yamlCollectionSupport` and `bru-as-code.suggestEnablingYamlCollectionSupport` were removed.

### Features

- Check scripts (code blocks in `.bru` files and scripts in `yaml` collection files) the way Bruno runs them: Each script is checked on its own, so variables of one script are not visible in another, and `await` and `return` can be used at the top level.
- Report errors for incorrect usage of `bru`, `req`, `res`, `test` and `expect` in scripts, e.g. unknown functions or arguments of the wrong type.
- Report `req`, `res` and `bru.grpc` as unavailable in scripts where Bruno does not provide them (e.g. `res` in pre-request scripts or `req` and `res` in gRPC requests), and stop suggesting them there.
- Support JSDoc type annotations and `require` calls in scripts. Required files are resolved relative to the collection root folder, like in Bruno.
- Show a warning when a script declares a top-level variable named `bru`, `req` or `res` (like the Bruno app).
- Add the setting `bru-as-code.cliPath` for choosing the Bruno CLI used for test runs. Without it, a CLI installed in the project (`node_modules/.bin/bru`) is now preferred over the global one. The test run output shows which CLI is used.
- Add the command `Bru-as-Code: Show last HTML test report`. HTML reports now always open in the same panel instead of a new one per test run.

### Fixes / Maintenance

- Add a "Do not ask again" option to the warning about nested collections. The warning can also be disabled via the new setting `bru-as-code.warnAboutConflictingCollectionRoots`.
- Align completions and hovers for `bru` and `req` with the Bruno documentation, e.g. `bru.cookies` and `bru.runner` are no longer suggested in gRPC scripts, `__dirname` and `__filename` are known, and the response of `bru.sendRequest` provides `data`.
- Fix an issue that caused test runs to fail if the path of the tested file or folder contained whitespace.
- Stop creating temporary `__temp_bru_reference.js` files. Existing ones are moved to the trash, and their `.gitignore` entry can be removed.
- Apply the compiler options (e.g. `strict`) of a `tsconfig.json` or `jsconfig.json` with `allowJs` in the collection root folder to scripts. Without such a file, scripts of different collections are not checked separately. The suggestion to create one is now shown for all collections.
- Stop offering completions and refactorings in scripts that would add code outside of the script (e.g. automatic imports or "Extract to function in global scope").
- Prevent renaming `bru`, `req`, `res` and the other objects provided by Bruno, and keep rename, find references, go to definition and highlights within the code of scripts.
- Limit inlay hints, semantic highlighting, the outline, folding and "Expand Selection" to the code of scripts, excluding the script headers.
- Leave JavaScript and TypeScript projects in workspaces without collections unaffected.
- Fix an issue that caused go to definition and find references in JavaScript files outside of collections (but in the same `jsconfig.json` / `tsconfig.json` project) to point to a non-existent file, and that caused internal helpers to be suggested there.

## [1.5.0] (2026-10-24)

### Features

- Add preview support for collections in the `yaml` format (`opencollection.yml`), which is disabled by default. It can be enabled via the new setting `bru-as-code.yamlCollectionSupport` (a window reload is required). If a `yaml` collection is found in the workspace, a dialog suggesting to enable the setting is shown (can be disabled via `bru-as-code.suggestEnablingYamlCollectionSupport`).
- Provide completions and hovers for persistent environment variables also in JS scripts within `additionalContextRoots` folders. If such a folder is used by multiple collections, the completions are merged per variable name and the hover shows the variable's values for all of them.

### Fixes / Maintenance

- Show only one completion per variable name for persistent environment variables (instead of one per environment), also if the variable is defined in multiple environments. For JS scripts, the details of all definitions are shown in the completion documentation.
- Add support for tags in folder settings files (`folder.bru`), which was introduced in version 4.3.0 of Bruno.
- Fix an issue that caused the `meta` block of `folder.bru` files not to be checked for missing, unknown, duplicate keys and missing `name` values.
- Fix an issue that caused the test explorer not to be updated when the `seq` in a `folder.bru` file was changed.
- Only load the Bruno collections when they are first needed (e.g. when opening a collection file, expanding the collection explorer or running tests) instead of on every start of the extension.

## [1.4.0] (2026-10-22)

### Features

- Add quick fixes for the diagnostics about a URL that does not match the `params:query` or `params:path` block in `.bru` request files. For query params, the URL or the `params:query` block can be updated to match the other one (if the `params:query` block is missing, the query params can be removed from the URL instead); for path params, the `params:path` block can be updated to match the URL.
- Use the request URL from the collection-wide `presets` in `bruno.json` as the default URL when creating a request file in the collection explorer (including matching `params:query` and `params:path` blocks for query and path params in the URL), and preselect the preset's `requestType` in the request type selection.

### Fixes / Maintenance

- Only update the URL and the `params:query` / `params:path` blocks of `.bru` request files on saving, if exactly one of the two was modified since the last save (previously, the `params:query` block always overwrote the URL's query params). The other side is then updated to match the modified one. If both were modified, nothing is changed and the new quick fixes can be used instead. Path param values are never overwritten from the URL, and the `params:query` block is removed if no query params are left.
- Make handling of unreadable or invalid `folder.bru` files consistent with the `yaml` format: The folder is now still registered with its settings file (without a sequence) instead of being skipped or having no settings file.
- Fix an issue that caused a collection to stay registered in the cache when only its root file (`bruno.json` or `opencollection.yml`) was deleted.
- Make renaming of a collection root folder in the collection explorer consistent with the `yaml` format: For `bru` collections, the `name` in `bruno.json` (and the `name` in the `meta` block of `collection.bru`, if present) is now adjusted too.
- Fix handling of nested collection root files: A collection root file (`bruno.json` or `opencollection.yml`) is now ignored if another collection root file exists in the same directory or in one of its subdirectories (a warning is shown in that case).
- Fix an issue that caused quick fixes and refactorings in code blocks of `.bru` files to insert code outside of the code blocks (e.g. an import at the top of the file or a function at the end of the file), which corrupted the file. These quick fixes and refactorings are not offered anymore.
- Show a warning in `.bru` request files and app files if their sequence clashes with the sequence of an app file in the same folder.
- Take app files into account when suggesting a sequence in `meta` blocks. For app files, the suggested sequence was previously based on sibling folders.
- Take app files into account for sequences in the collection explorer: When creating, moving, pasting or deleting request files or app files, the sequences of both are now adjusted together, so that they do not clash.
- Fix an issue that could cause the test explorer to miss updates when several files (e.g. an environment file and a request file) changed at the same time.
- Fix an issue that caused the extension to be offered as a formatter for all JavaScript files in the workspace, although it only formats `.bru` files.
- Use the term "section" instead of "block" in the variable completions and variable hovers of `.bru` files (e.g. `Section 'vars:pre-request'`), so that the wording is consistent with the `yaml` format.
- Fix an issue that caused the closing quote of a string to be removed when selecting a variable completion directly behind it (e.g. in a `body:json` block).

## [1.3.3] (2026-10-10)

### Fixes / Maintenance

- Add support for `ws` (websocket) requests in `bru` format (including syntax highlighting, diagnostics, completions and hovers).
- Fix an issue that caused loading of diagnostics to fail if dictionary blocks contained annotations before disabled fields.
- Fix an issue that caused completions in code blocks of `.bru` files to include internal helper functions (e.g. `script_grpc_before_call_start`) that do not exist in Bruno.

## [1.3.2] (2026-10-01)

### Fixes / Maintenance

- Add support for features introduced in Bruno 4.2.0:
    - Inheritance for environment variables (including syntax highlighting, diagnostics, completions and hovers)
    - `grpc` requests with the newly introduced scripting blocks (including syntax highlighting, diagnostics, completions and hovers)
- Restrict intellisense for inbuilt Bruno runtime objects `req` and `res` in `.bru` files to correct blocks, where they actually are available.

## [1.3.1] (2026-09-26)

### Fixes / Maintenance

- Fix an issue that caused files without a `.bru` extension to not be displayed in the collection explorer.
- Make ordering of items in collection explorer not depend on the casing of the item names.

## [1.3.0] (2026-09-06)

### Features

- Provide diagnostics for dictionary block fields where the value does not match the corresponding type annotation.
- Provide diagnostics for duplicate keys for all dictionary blocks.
- Provide proper diagnostics and syntax highlighting and some basic completions for app files.

### Fixes / Maintenance

- Adjust diagnostics to allow new key `forwardAuthorizationHeader` in settings blocks and new dictionary block `app` in request files (both introduced in version 4.1.0 of `Bruno`).
- Add support for multiline descriptions and simple field values in dictionary blocks (diagnostics and syntax highlighting).
- Update definitions for `Bruno` Javascript API to match current version `4.1.0`.
- Ask for confirmation before overwriting source file with copy-and-pasted version of same file in collection explorer.

## [1.2.5] (2026-08-05)

### Fixes / Maintenance

- Add basic support for type annotations (`@number`, `@boolean`, `@object`) in dictionary blocks: Syntax highlighting and diagnostics.
- Fix high severity vulnerabilities for `brace-expansion` package.

## [1.2.4] (2026-07-30)

### Fixes / Maintenance

- Fix an issue where completions/hovers for referencing folder or request variables were not filtered by the scope, in which they were available. E.g. a variable defined in the block `vars:pre-request` of a request file was provided as a completion option for `bru.getRequestVar` in the `script:post-response` block.
- Add basic support for `@description` in dictionary blocks: Syntax highlighting and diagnostics.

## [1.2.3] (2026-07-28)

### Fixes / Maintenance

- Add proper support for Auth types `oauth1` and `akamai-edgegrid` (diagnostics, completions).
- The extension now distinguishes between app files and request files. For app files, only basic syntax highlighting is provided currently. To be extended in the near future.
- Fix an issue that caused duplicate sequences among sibling folders to not be recognized by the language server.
- Fix an issue that caused completions for variables in non code blocks to not be provided.

## [1.2.2] (2026-07-24)

### Fixes / Minor Improvements

- Fix an issue where no completions where provided within `meta` and `settings` blocks.

## [1.2.1] (2026-07-20)

### Fixes / Minor Improvements

- Fix an issue where selecting a completion for a `meta` block inserted `-infinity` for the sequence, when all sibling items had invalid sequences.

## [1.2.0] (2026-07-19)

### Features

- Add intellisense for environment variables used in `bru.deleteEnvVar` inbuilt functions (Hover and Completions).
- Add intellisense for static script variables, defined in blocks `vars:pre-request` or `vars:post-response`, and for their corresponding inbuilt functions (`bru.getRequestVar`, `bru.getFolderVar`) (Hover and Completions).

### Fixes / Minor Improvements

- Fix intellisense for Bruno variables in nested inbuilt functionś.
- Fix an issue where an incorrect error was shown when defining a `docs` block in a `collection.bru` file.
- Fix an issue, where a misleading completion for adding a `meta` block in a `collection.bru` file was returned.
- Fix an issue, where the invalid value `inherit` was provided via completions for `auth` blocks in `collection.bru` files.

## [1.1.2] (2026-05-18)

### Fixes / Minor Improvements

- Remove `types` field from `compilerOptions` in auto-generated tsconfigs.

## [1.1.1] (2026-05-17)

### Fixes / Minor Improvements

- Provide typings for inbuilt functions also in JS scripts within `additionalContextRoots` folders.
- Fix syntax highlighting for variable references within JSON blocks.
- Try to reduce cache refresh duration by minimizing number of file system operations.

## [1.1.0] (2026-05-10)

### Features

- Add options for copying and pasting a single file in the collection explorer.

### Fixes / Minor Improvements

- Show spinner while updating environment via Collection Explorer.
- Improve handling for duplicating files via collection explorer:
    - Open the duplicated file after the process is completed.
    - For a request file, the duplicated request will be inserted directly after the source file.
- Update all npm package versions in order to fix some vulnerabilities
- Speed up extension activation by awaiting cache refresh and necessary initializations in `activate` function.
- Fix syntax highlighting for dictionary block fields with array values or whitespaces.
- Fix parsing of dictionary block simple fields with values containing whitespaces and/or brackets.

## [1.0.3] (2026-04-27)

### Fixes / Minor Improvements

- Avoid triggering uncaught errors on extension start by only attempting to restart Language client if it's actually running.

## [1.0.2] (2026-04-26)

### Fixes / Minor Improvements

- Add correct syntax highlighting for block `body:graphql`.
- Add missing validation of JSON syntax for `body:graphql:vars` block and remove incorrect validation of JSON syntax for `body:graphql` block.
- Make syntax highlighting for blocks more tolerant towards whitespaces.
- Add refresh of server-side cache whenever client-side cache is refreshed.
- Fix issue where renaming a file or folder in the collection explorer raised a validation error if the name was not changed.
- Add missing option for unselecting an environment for a collection in the collection explorer.
- Fix issue with selected environment not being displayed in hovers for environment variables.

## [1.0.1] (2026-04-22)

### Fixes / Minor Improvements

- Fix issue with missing path arguments when calling Bruno CLI for test execution for a subfolder / file in a collection.
- Fix syntax highlighting for block `body:graphql`.
- Add missing validation of JSON syntax for `body:graphql` block.
- Fix incorrectly displayed error for `settings` block when not defining all optional fields.

## [1.0.0] (2026-04-20)

### Breaking changes

- A different section key and a different value format is used for configuring the environment to use for test execution.
- The user setting `bru-as-code.allowInstallationOfBrunoCliViaNpx` for using npx for triggering testruns is not supported anymore.

### Features / Major Improvements

- Enable configuration of the environment to use for testruns to be set per collection.
    - Also display the current setting in the collection explorer and add a dialog for selecting the environment when clicking on the root folder item.
- Improve grouping and sorting of context menu items in collection explorer.
- Provide completions for keys in all dictionary blocks.
- Replace existing Snippets with context-aware completions for full blocks. Therefore, only blocks that would be valid are shown.
    - The completions also provide additional text edits in certain cases where conditionally mandatory blocks either exist and would become invalid or don't exist and would become mandatory.

### Fixes / Minor Improvements

- Add support for blocks for additional params for OAuth2 auth (diagnostics, snippets).
- Add support for new fields/values for OAuth2 auth blocks (grant type: new value 'implicit' and new field 'token_source').
- Try to speed up cache refreshes by reading directories recursively instead of level-by-level.

## [0.22.1] (2026-04-02)

### Fixes / Minor Improvements

- Fix issue with misleading diagnostics in code blocks stating that an object is `unknown` by filtering them out.
- Fix incorrect definitions for optional fields/parameters in the type definitions for inbuilt runtime methods.

## [0.22.0] (2026-03-29)

### Features / Major Improvements

- Add basic intellisense (Hover + Completions) for different types of dynamic variables (global variables, environment variables and runtime variables) defined in other `.bru` files within the same collection.
    - Currently checks for `Read` and `Write` access (i.e. deletions are not taken into account yet).

### Fixes / Minor Improvements

- Fix issue with incorrect syntax highlighting for JSON request body blocks when using only a variable in the body.
- Fix an issue, where selecting a completion for an environment variable in a non-code block would sometimes cause the following text in the line to be overwritten.
- Update list of inbuilt functions for which intellisense is provided.

## [0.21.7] (2026-03-15)

### Fixes / Minor Improvements

- Fix issue with incorrect diagnostics being shown that requests with same sequence exist in same folder.
- Trigger a refresh of diagnostics initially after language server initialization.

## [0.21.6] (2026-03-15)

### Fixes / Minor Improvements

- Try to fix remaining issues with `.bru` files not being matched with cached items under Windows by normalizing the paths before comparing them.
- Try to fix issue with info popup for pending language request not being closed properly sometimes.

## [0.21.5] (2026-03-14)

### Fixes / Minor Improvements

- Try to fix issue with `.bru` not being recognized as descendants of collections folders under Windows by using normalized drive lettter casing when comparing paths.

## [0.21.4] (2026-03-14)

### Fixes / Minor Improvements

- Improve debug logging for determining collection root folders and finding ancestor collection root for path.

## [0.21.3] (2026-03-14)

### Fixes / Minor Improvements

- Try to fix issue with `.bru` not being recognized as descendants of collections folders under Windows by adjusting options for globs.

## [0.21.2] (2026-03-14)

### Fixes / Minor Improvements

- Fix vulnerability in transitive dependency `serialize-javascript` via version bump.
- Fix issue with incorrect completions generated from Typescript Plugin outside of code blocks.
- Try to fix issue with missing collections under Windows by making used glob patterns independent from type of path separator.

## [0.21.1] (2026-03-02)

### Fixes / Minor Improvements

- Add correct handling of commented out fields in Dictionary blocks and Array blocks.
- Provide error diagnostics, if a dictionary block array field is missing a closing bracket for the values.
- Try to stabilize flaky diagnostics provider for multiple request files with same sequence in same folder.

## [0.21.0] (2026-02-25)

### Features / Major Improvements

- Migrate almost all language features for auto updates on save, completions and diagnostics for `.bru` files to a dedicated language server.
- Also migrate all language features for `.js` files to the language server.
    - This should improve the performance and help reduce delays for language feature requests.

### Fixes / Minor Improvements

- Add insertion of closing brackets for environment variable completions in non code blocks, when missing.

## [0.20.6] (2026-02-05)

### Fixes / Improvements

- Add workaround for avoiding error due to `lstat` not recognizing certain files as files (occured for a file when using the external npm package `@readme/openapi-parser`).

## [0.20.5] (2026-02-04)

### Fixes / Improvements

- Apply auto fix for high severity vulnerability in `@isaacs/brace-expansion`.

## [0.20.4] (2026-02-01)

### Fixes / Improvements

- Migrate formatter to newly created language server, which should help reduce delays.
- Fix commad args for Bruno CLI when running requests with multiple included/excluded tags.
- Make functions for determining test results per descendant item more resilient by avoiding fetching data from filesystem.
- Increase resilience for function that should reveal item in collection explorer by improving error handling.
- Restrict completions for variables in non-code blocks to only be provided, when the position is within a variable reference.

## [0.20.3] (2026-01-27)

### Fixes / Improvements

- Use recursive option per default when triggering test run via collection explorer without using dialog.
- Fix syntax highlighting in JSON blocks for cases where multiple variables are referenced in the same line.

## [0.20.2] (2026-01-24)

### Fixes / Improvements

- Do not show errors for `example` blocks in request files.
- Improve syntax highlighting for plain-text blocks and for dictionary blocks.
- Fix syntax highlighting for variables outside of strings in JSON request body blocks.
- Use same end of line character(s) for formatting as for current document.
- Add diagnostic (error) for environment variables with multiple definitions in same file.

## [0.20.1] (2026-01-19)

### Fixes / Improvements

- Do not open test run dialog when triggering tests via Testing explorer, since this lead to unwanted side effects (test run duration started running before the run was actually triggered).
- Try to stabilize revelation of items in collection explorer by removing check if item exists in the file system, because this caused the process to get stuck for a few seconds.
- Add additional subscriptions to events for revealing item in collection explorer.
- Update used Bruno CLI version to `3.0.2` for triggering testruns via npx.

## [0.20.0] (2026-01-18)

### Features

- Add option for configuring test run via dialog (included tags, excluded tags, recursive, parallel, bail).
    - When triggered via Testing explorer, the dialog will always be shown (if selected items are only from a single collection).
    - In the collection explorer, the new dialog can be opened via a new context menu option.
- Add new user setting `bru-as-code.sandboxDeveloperMode` for using Javascript sandbox `developer` during test execution.

### Fixes / Improvements

- Fix an issue, where formatting a `bru` file with a code block with a missing closing bracket would insert text (by making code block parsing more restrictive).
- Add support for custom HTTP method blocks (Syntax highlighting, Diagnostics, Snippets).
- Add support for new fields `timeout`, `followRedirects` and `maxRedirects` in settings block (Diagnostics, Snippets, Completions).
- Adjust diagnostic for no existing `tests` or `assert` block to also check for a `post-response` block.
- Add diagnostic for cases where the same request tag is defined multiple times.
- Remove non-working filtering option by request tags in testing explorer.

## [0.19.2] (2026-01-09)

### Fixes / Improvements

- Fix issues that occured for documents where CRLF line breaks were used.
    - Incorrect diagnostics were shown for code blocks saying that there was text outside of blocks.
    - Language features did not work correctly for code blocks and only were shown as loading continuously.

## [0.19.1] (2026-01-07)

### Fixes / Improvements

- Fix an issue, where errors were thrown when trying to access data from a file that was deleted in the meantime.

## [0.19.0] (2026-01-06)

### Features

- Add basic intellisense for tags in request files (hovers and completions).

### Fixes / Improvements

- Fix an issue, where request files in the Testing view were not reloaded after modifying the request tags.
- Improve resilience of file system operations by handling unexpected errors explicitly.
- Improve response times of collection explorer by using only cached items.
- Show request tags in collection explorer again, after this did not work correctly for some time.

## [0.18.1] (2025-12-29)

### Fixes / Improvements

- Fix an issue, where uncaught exceptions were thrown when trying to fetch child items in the explorer.

## [0.18.0] (2025-12-28)

### Features

- Add basic intellisense for environment variables within `.bru` and `.js` files (hovers and completions) for references in non-code blocks and for the following inbuilt functions in code blocks (dynamic variable references are only considered if they are in the active file):
    - `bru.getEnvVar`
    - `bru.setEnvVar`
- Display request tags in Collection explorer and in the testing view.
- Enable filtering by request tags in the testing view.

### Fixes / Improvements

- Fix incorrect insertion of text when formatting code blocks that only contain a linebreak.
- Fix exception being thrown when trying to format code block that is completely empty, by fixing the block parsing.

## [0.17.11] (2025-11-23)

### Fixes / Improvements

- Fix some timing issues that could occur while performing changes via explorer:
    - When creating a new request file, it should always be revelealed in the explorer. This sometimes failed before.
    - When using drag&drop to move a request file, sometimes the diagnostic would appear that the sequence is the same as an another file in the same folder, even though this wasn't the case. This should not occur anymore.

## [0.17.10] (2025-11-19)

### Fixes / Improvements

- Fix sequence for request file when created via collection explorer in folder without other requests.
- Bump all dependencies in order to use versions without CVEs.

## [0.17.9] (2025-11-09)

### Fixes / Improvements

- Add missing normalization of sequences for source directory when moving file to other folder.
- Avoid incorrectly showing warning that file is outside of valid collections by waiting a few seconds in case of the file being moved and the cache not being quite up to date yet.

## [0.17.8] (2025-11-09)

### Fixes / Improvements

- Fix sorting of requests and folders by sequence in test explorer view.
- Improve stability and transparency for language features.
    - Ensure that unique identifiers are used internally for the temp JS update requests.
    - Show notification when waiting longer than expected for temp JS update.
    - Show warning for `bru` files that are not inside a valid collection, that intellisense will be limited.

## [0.17.7] (2025-10-26)

### Fixes / Improvements

- Filter out incorrect diagnostics for `expect` statements referring to `JestMatchers` (only seems to have occured when using `@types/jest` npm package).
- Make handling of temp JS file updates more resilient by restarting entire queue when running into a timeout (instead of just throwing an error).

## [0.17.6] (2025-09-15)

### Fixes / Improvements

- Add a warning in the readme about using other extensions for `.bru` files simultaneously with this one.
- Add further advice on improving intellisense in the readme via `tsconfig` options.
- Filter out misleading Typescript error in `.bru` files stating that elements of an array implicitly have an `any` type.

## [0.17.5] (2025-09-06)

### Fixes / Improvements

- Improve performance for fetching completion items within code blocks of `.bru` files.
- Fix some Promise-related issues with queuing temporary JS file update requests that could have caused memory leaks.

## [0.17.4] (2025-09-04)

### Fixes / Improvements

- Add support for `tags` field in `meta` block of request files.
- Fix some issues related to temporary JS file updates:
    - Fix issue where no new temp JS file was created if the content of the last file was the same as for the new request, even if it was for a different path.
    - Fix issue where warnings were produced because of trying to clean up temp JS files when there weren't any existing ones.

## [0.17.3] (2025-09-01)

### Fixes / Improvements

- Fixes an issue, where an exception was thrown by the `Bruno` CLI process when triggering a testrun because of deletions of temp JS files in the background.
    - Deletions are canceled in this situation now.

## [0.17.2] (2025-08-30)

### Fixes / Improvements

- Fix issues from version `0.17.0` with providing intellisense for inbuilt `Bruno` functions in JS files.

## [0.17.1] (2025-08-24)

### Fixes / Improvements

- Reverts last few changes that were added for version `0.17.0` since some bigger issues have occured when working with that version.
- Do not show errors in JS files that are inside collections for inbuilt `Bruno` variables like `bru`, `req` and `res`.

## [0.17.0] (2025-08-24)

**Note: Version had to be withdrawn because of some bigger issues - will try to fix them and add the feature in an upcoming version again**

### Fixes / Improvements

- Do not show errors in JS files that are inside collections for inbuilt `Bruno` variables like `bru`, `req` and `res`.

### Features

- Provide intellisense for builtin Bruno functions (e.g. `bru.getVar(...)` or `res.getStatus()`) when used within JS files.

## [0.16.3] (2025-08-16)

### Fixes / Improvements

- Show suggestion for adding `tsconfig.json` files for each collection because otherwise the typescript language server runs into issues when trying to determine the project.
- Try to make intellisense features more reliable and faster by adding queuing of all update requests for temporary JS files and removing outdated requests from the queue whenever sensible.
- Fix parsing of curly brackets within code blocks, JSON request body blocks and plain text blocks ("docs").

## [0.16.2] (2025-07-28)

### Fixes

- Fix issue with tabs staying open after deleting item via collection explorer.

## [0.16.1] (2025-07-27)

### Fixes

- Fix issue with displaying error for allowed but redundant 'meta' block in collection settings file.
- Avoid causing errors when removing folders via collection explorer by switching to fs function instead of using VS Codes `applyEdit`.

## [0.16.0] (2025-07-24)

### Features

- Add syntax highlighting, snippet, completion items and diagnostics for new `settings` block in request files.
- Fix incorrect statement in last changelog regarding formatting: The VS Code setting for formatting on save is respected.
- Bump Bruno CLI version used for executing tests via npx to '2.8.0'

## [0.15.0] (2025-07-22)

### Features

- Add first version of formatting code blocks via prettier.

## [0.14.0] (2025-07-20)

### Features

- Provide diagnostics for collectons settings files

### Fixes / Improvements

- Make all file system operations async (for reducing waiting time before being able to continue with other actions for cases where a file system operation takes longer for some reason).
- Update all npm packages
- Bump Bruno CLI version used for executing tests via npx to '2.7.0'

## [0.13.1] (2025-07-16)

### Fixes

- Add missing adjustment for name field in meta block when renaming or duplicating a request file or a folder with a settings file

## [0.13.0] (2025-07-13)

### Features

- Add correct handling of folder sequences in explorer and in test runner.
- Add handling of cancellation tokens for language features.

## [0.12.3] (2025-07-02)

### Fixes

- Fix items being displayed multiple times after moving / renaming items via collection explorer.

## [0.12.2] (2025-07-01)

### Fixes

- Fix condition for aborting waiting state for temp js file to be in sync

## [0.12.1] (2025-06-29)

### Fixes

- Fix format of features list in readme

## [0.12.0] (2025-06-29)

### Features

- Add own output channel for extension for log messages and add logging for some events.

### Fixes

- Do not update diagnostics for `.bru` files on external modifications because it can lead to incorrect diagnostics when multiple files are updated.
- Avoid deadlocks while waiting for temporary js file to be updated and improve resilience of the waiting mechanism.

## [0.11.1] (2025-06-26)

### Fixes

- Update diagnostics for `.bru` files on deletions or external modifications

## [0.11.0] (2025-06-24)

### Features

- Add snippet for auth mode block in folder settings files
- Provide remaining diagnostics for folder settings files

### Fixes

- Add validation that path is unique when creating or renaming items in the collection explorer
- Add validation that dictionary blocks have at least one line of content

## [0.10.1] (2025-06-22)

### Fix

- Use smaller icon

## [0.10.0] (2025-06-22)

### Fix

- make default HTML report path independent of operating system

### Features

- provide some diagnostics for folder settings files (`folder.bru`)
