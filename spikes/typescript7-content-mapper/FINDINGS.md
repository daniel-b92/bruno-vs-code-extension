# Findings: assumptions 1 to 9 of the Typescript 7 migration plan (#585)

Tested on 2026-12-25 (Linux) and 2026-12-26 (Windows, assumptions 1 to 3) with the throwaway mapper in this folder (see [README.md](./README.md) for running it).

|                   |                                                                           |
| ----------------- | ------------------------------------------------------------------------- |
| Typescript        | 7.1.2 (TS 6 comparisons: 6.0.3)                                           |
| VS Code           | 1.151.1                                                                   |
| Typescript 7 ext. | `TypeScriptTeam.native-preview` 1.1.0                                     |
| Linux             | 7.0.0 (x64), Node 24.23.0                                                 |
| Windows           | 10.0.26100 (x64, `windows-latest`), Node 24.24.0; only assumptions 1 to 3 |

## Summary

| #   | Assumption                                                                                       | Result                                                   |
| --- | ------------------------------------------------------------------------------------------------ | -------------------------------------------------------- |
| 1   | `bruno-runtime.d.ts` outside of the workspace can be referenced by its absolute path             | **Confirmed**, also on Windows                           |
| 2   | The supplemental script makes `expect` / `test` visible, identical declarations cause no errors  | **Wrong in some setups**                                 |
| 3   | `require` in virtual `.js` files is resolved in the inferred project (`ESNext`, `Bundler`)       | **Confirmed**, with one gap in the plan                  |
| 4   | "Ignore" directives without an original position hide errors in synthesized code                 | **Confirmed** (not for syntax errors)                    |
| 5   | Registering `.yml` doesn't break other Yaml features                                             | **Wrong** (formatting, highlights), accepted: see below  |
| 6   | The TS 6 server ignores `contentMappers` in a `tsconfig.json`                                    | **Confirmed**                                            |
| 7   | Quick fixes that insert several lines work within a single verbatim span                         | **Confirmed**, but fixes can add `import`s into blocks   |
| 8   | Bruno files are type checked in a project with a `tsconfig.json` that doesn't set `allowJs`      | **Confirmed**, but `.js` files lose `bru` etc.           |
| 9   | `bru` / `req` / `res` are available in `.js` files of an additional context root with own config | **Wrong**, as the plan suspected (there is a workaround) |

The plan says to revise it before starting issue 2, if one of the first three fails. This applies to assumption 2.
There is a tested alternative that does not change the rest of the design and makes the supplemental script simpler: the
types of `expect` and `test` are shipped with the mapper. Assumption 5 affects only a part of the plan: formatting in the
request files of Yaml collections needs a default formatter on TS 7. Assumptions 7 to 9 don't change the design either.
They add work to the middleware (7) and gaps to the table of expected behavior (8 and 9).

**Decisions:**

- Yaml collections are supported on TS 7, despite the limitation for formatting (assumption 5).
- The types are shipped with the mapper (assumption 2).

The mapper approach as a whole works: `registerContentMappers` with a bundled mapper gave hovers, definitions and
diagnostics in `.bru` files in VS Code.

## Where the evidence is

| Runner              | What it covers                                                          | Report                                                     |
| ------------------- | ----------------------------------------------------------------------- | ---------------------------------------------------------- |
| VS Code + TS 7 ext. | Assumptions 1 to 3, inferred project (tier 1)                           | [results/vscode-linux.md](./results/vscode-linux.md)       |
| `tsc --lsp`         | The same scenarios without VS Code                                      | [results/lsp-linux.md](./results/lsp-linux.md)             |
| `tsc -p` (tier 2)   | Assumptions 2 and 4 with a `tsconfig.json`; reports errors in all files | [results/tsc-linux.md](./results/tsc-linux.md)             |
| VS Code + TS 7 ext. | Assumption 4                                                            | [results/vscode-a4-linux.md](./results/vscode-a4-linux.md) |
| `tsc --lsp`         | Assumption 4                                                            | [results/lsp-a4-linux.md](./results/lsp-a4-linux.md)       |
| VS Code + TS 7 ext. | Assumption 5 with the mapper only, compared to no Typescript            | [results/vscode-a5-linux.md](./results/vscode-a5-linux.md) |
| VS Code, TS 6 and 7 | Assumption 5 with this extension, compared to today                     | [results/yaml-real-linux.md](./results/yaml-real-linux.md) |
| VS Code, TS 6       | Assumption 6                                                            | [results/ts6-linux.md](./results/ts6-linux.md)             |
| VS Code + TS 7 ext. | Assumption 7                                                            | [results/vscode-a7-linux.md](./results/vscode-a7-linux.md) |
| `tsc --lsp`         | Assumption 7                                                            | [results/lsp-a7-linux.md](./results/lsp-a7-linux.md)       |
| VS Code + TS 7 ext. | Assumption 8                                                            | [results/vscode-a8-linux.md](./results/vscode-a8-linux.md) |
| `tsc --lsp`         | Assumption 8, also records the project of each file                     | [results/lsp-a8-linux.md](./results/lsp-a8-linux.md)       |
| `tsc -p` (tier 2)   | Assumption 8, also records the files of the program                     | [results/tsc-a8-linux.md](./results/tsc-a8-linux.md)       |
| VS Code + TS 7 ext. | Assumption 9                                                            | [results/vscode-a9-linux.md](./results/vscode-a9-linux.md) |
| `tsc --lsp`         | Assumption 9                                                            | [results/lsp-a9-linux.md](./results/lsp-a9-linux.md)       |
| `tsc -p` (tier 2)   | Assumption 9                                                            | [results/tsc-a9-linux.md](./results/tsc-a9-linux.md)       |
| All three           | Assumption 2, alternative 3 (shipped types)                             | `results/*-a2-shipped-linux.md`                            |
| VS Code, `--lsp`    | Assumption 7, `source.fixAll`                                           | `results/*-a7-fix-all-linux.md`                            |
| All three           | Assumption 9 with shipped types                                         | `results/*-a9-shipped-linux.md`                            |

VS Code and `tsc --lsp` gave the same results. In the reports, `FAIL` means that an expectation did not hold.

### Windows

Assumptions 1 to 3 were run on Windows in a [GitHub workflow](https://github.com/daniel-b92/bruno-vs-code-extension/actions/runs/51931897833): with `tsc --lsp` and in VS Code, assumption 2 also
with `tsc -p`. **All 206 checks have the same result as on Linux**, and the observed values only differ in their paths.
The reports are `results/*-win32.md`. The comparison is done by
[harness/compareWithLinux.js](./harness/compareWithLinux.js).

The scenarios with automatic type acquisition (`a2-ata-*`) were not run there, since the shipped types don't need it.

## Assumption 1: absolute path of `bruno-runtime.d.ts`

`/// <reference path="..." />` in the supplemental script, with the file outside of the workspace in a folder whose
name contains spaces, `'`, `()`, `&` and `ü`:

- The runtime objects are typed, hovers work and "go to definition" leads into the file.
- On Windows, absolute paths with a drive letter work with backslashes and with forward slashes. This is also the case if
  the lower-case drive letter of VS Code (`d:`) differs from the one of the path (`D:`).
- The shipped types (see assumption 2) also work on Windows, if the mapper is on another drive than the workspace
  (`a2-shipped-no-types`, mapper on `D:`, workspace on `C:`).
- With a wrong path, every use is reported as `Cannot find name 'bru'`, plus the generic error `18080` on the first
  line (see "Errors in synthesized code" below). So a broken path would not go unnoticed.

## Assumption 2: supplemental script

### What holds

- `expect` / `test` / `bru` are typed in `.js` files of the same project, while a Bruno file is open. They are gone
  once VS Code has released the closed Bruno file, as the plan predicts.
- 100 Bruno files with identical `declare var` declarations cause no errors. A control with `declare const` shows that
  duplicates would be reported.
- Two collections with separate `node_modules` containing the same versions cause no errors.
- `import("chai")` is resolved from the folder of the Bruno file.

### What fails

| Setup                                                                  | Result                                                                         |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Collection without `@types/chai` / `@types/mocha`, no type acquisition | **Error in every Bruno file** of the collection                                |
| Same, next to a collection with the types                              | Error in the files of the collection without types                             |
| Same, and the collection without types comes first                     | Additionally, `expect` is **`any` in all files**, also where the types exist   |
| Tier 2 with `moduleDetection: "force"` in the `tsconfig.json`          | `Cannot find name 'expect'` in every Bruno file                                |
| Two collections with different `@types` versions, `tsc` only           | 29 errors within the `.d.ts` files in `node_modules`; none with `skipLibCheck` |

The error for missing types comes from the unresolved `import("chai")` in the supplemental script. In the editor, it is
shown on the first line of the Bruno file as `18080: Virtual code produced by the content mapper '...' has problems
with no corresponding location in this file`, which does not tell the user what is wrong. `tsc` shows `TS2307` at a
position in the `.bru` file that has nothing to do with it.

The two-versions case was only checked for errors in the Bruno files in the editor, not for errors in opened `.d.ts`
files.

### Automatic type acquisition decides how often this happens

With type acquisition (enabled by default in VS Code, `js/ts.tsserver.automaticTypeAcquisition.enabled`), the server
downloads `@types/chai` and `@types/mocha` itself. Then the collections without types have neither errors nor `any`
(verified in VS Code and with `tsc --lsp`), after a short time in which the error is still shown (about 3 s here).

So in tier 1, the failure needs type acquisition to be unavailable: disabled in the settings, offline, no `npm`, or
behind a proxy that blocks the registry. `tsc` (tier 2 on the command line) never acquires types. Whether the editor
does for projects with a `tsconfig.json` was not tested.

### Alternatives

Tested with the failing setups above and with globals in `.js` files.

**Recommended: ship the types with the mapper** (alternative 3, scenarios `a2-shipped-*`). `@types/chai` and
`@types/mocha` become dependencies of the mapper package (about 250 KB unpacked, incl. their own dependencies). A single file
declares all globals (see [mapper/globals-shipped.d.ts](./mapper/globals-shipped.d.ts)):

```ts
/// <reference path="./bruno-runtime.d.ts" />
/// <reference types="chai" />
/// <reference types="mocha" />
declare var expect: Chai.ExpectStatic;
declare var test: Mocha.TestFunction;
```

The supplemental script of every Bruno file only consists of a reference to it:

```ts
/// <reference path="<mapper>/globals-shipped.d.ts" />
```

| Setup                                                               | Shipped types                          | One folder per workspace (alternative 2)  |
| ------------------------------------------------------------------- | -------------------------------------- | ----------------------------------------- |
| No type packages                                                    | typed, no errors                       | no errors, `any` without type acquisition |
| Only one collection has them, any order                             | typed, no errors                       | typed, no errors                          |
| Two collections with different versions                             | typed, no errors                       | typed, no errors                          |
| Only `@types/chai` is installed                                     | typed, no errors                       | **error in every Bruno file**             |
| `moduleDetection: "force"`                                          | no errors                              | not tested on its own                     |
| `"types": ["mocha"]` in the config, with another version            | no errors                              | no errors (separate check)                |
| Scripts also `require` the `chai` of their collection, two versions | `tsc` only: 13 errors in `.d.ts` (`*`) | the same                                  |

(`*`) None with `skipLibCheck`, and none in the Bruno files in the editor.

- Nothing depends on the collections: no folder has to be found, nothing has to be watched, no new registration after
  `npm install`, and no type acquisition is needed.
- **Versions installed by the user are still preferred**, if they are in the `node_modules` next to the
  `tsconfig.json` (tier 2) or in the root of the workspace (tier 1). Otherwise (e.g. a collection in a subfolder
  without a config), the shipped ones are used (`a2-shipped-version-*`).
- **Change for users:** `expect` is typed for users who have `any` today, so they can see new errors, e.g. for the
  methods of `chai` plugins without types. With type acquisition, this can already happen today.
- `test` should not be declared by hand. In a separate check (not part of the spike), a handwritten type caused `TS2403`
  in every Bruno file, if the config lists `"types": ["mocha"]`.
- It also works if `npm` hoists the types to the `node_modules` of the project, from which the collection is a subfolder
  (separate check with `tsc -p`, for the mapper and for the `types` entry of assumption 9).

**Alternative 2: the same declarations in every file, based on one folder with type packages** (scenarios `a2-alt-*`,
`a2-ata-alt-*`). The mapper or the client determines one folder per workspace, and all files reference the types in its
`node_modules/@types`, or `import("chai")` with `// @ts-ignore` if there is none. This also fixes the setups of the table
under "What fails", but it needs code for finding the folder, for reacting to changes and for each package that is
missing on its own (see the comparison above).

Rejected:

- `// @ts-nocheck` in the supplemental script: no errors, but the order of the files still decides whether `expect`
  and `test` are `any` everywhere.
- Removing error `18080` in the middleware (not tested): it would hide every error in synthesized code and does not
  help `tsc`. Replacing its message for syntax errors is a different matter, see assumption 4.

## Assumption 3: `require`

The inferred project reports `module` 99 (`ESNext`) and `moduleResolution` 100 (`Bundler`), in VS Code and in
`tsc --lsp`.

With relative paths rewritten by the mapper, these are resolved and typed, from a Bruno file in the collection root and
from a nested one: relative paths with and without extension, a folder with `index.js`, ES module syntax, JSON, a folder
outside of the collection, packages with their own types and with `@types`, and `require` within a callback. Hovers and
definitions work, also on the rewritten path string (mapped as an "atom").

- The rewriting is necessary: without it, the nested file gets `Cannot find module`.
- **Gap in the plan:** it only mentions `require`. JSDoc `import("./lib/x")` types, dynamic `await import("./lib/x")`
  and `require` with a template literal are also relative to the collection root today (the plugin resolves all module
  names from there), but get `TS2307` in a nested file, if only `require("...")` is rewritten. The mapper should rewrite
  all of them, using a tokenizer instead of the regular expression of the spike. The JSDoc types are within comments, so
  they need separate handling.
- A package without any types is reported with `TS7016`, because the inferred project is `strict`. The plugin does not
  filter this code either. Whether users see it today was not checked.

## Assumption 4: "ignore" directives

One `ignore` directive for every range of the virtual text without a mapping, with `-1, -1` as original range (`0, 0`
works as well). Same results with `tsc --lsp`, `tsc -p` and in VS Code (scenarios `a4-*`).

- **Type errors in synthesized code are hidden**, also the ones of supplemental scripts. Without directives, they are
  reported as `18080` on the first line (with `tsc` at an unrelated position).
- Errors of the user code stay, also in the first character behind a synthesized range.
- **Syntax errors are not affected by directives**: the reports with and without them are the same. Synthesized code is
  valid by itself, so they are caused by the user's code. Hiding them is not wanted, but their position can be
  unhelpful:

| Code of the block                             | Reported in the editor                   |
| --------------------------------------------- | ---------------------------------------- |
| `test("a", () => {}`, `const a = 1 +`, `bru.` | on the closing line of the block         |
| `}` (one too many)                            | on the closing line of the block         |
| `if (true) {`, unterminated template/comment  | **only `18080` on the first line** (`*`) |

(`*`) `tsc` shows the real message, but at a misplaced position (the `tests {` line or the empty line before it). The `18080` diagnostic carries no related information that the middleware could use. How the plugin reports these cases today was not checked.

Unclosed brackets are common while typing, so this is worth improving. With the directives, type errors in synthesized
code are hidden, so a remaining `18080` most likely means a syntax error in the user's code. The middleware could
replace its message, and take the position from `acorn` (issue 2 ports the parser to it anyway). **Not tested.**

A directive for the supplemental script also removes the error of assumption 2 for collections without type packages.
It is **not an alternative** there: `expect` is still `any` in all files, if such a collection comes first
(`a4-supplemental-untyped-first`).

## Assumption 5: registering `.yml`

Yaml files were observed in VS Code: one outside of a collection (empty virtual text) and a request with a script.
Prompts, highlights and notifications were read from the user interface. Stand-ins played another Yaml extension
(formatter, outline symbols, highlights).

The registrations of the server for mapped files apply to **all `.yml` files of the workspace**: the TS 7 extension adds
its providers for the whole file pattern. The "empty text" of the plan for other Yaml files does not prevent this.

### What changes for users

The extension of this repository on TS 6 (today) compared to TS 7 with `.yml` registered (`npm run yaml-real`). Its
language server has a formatter of its own for the request files, which is why formatting breaks even without any other
Yaml extension.

| Situation                                                 | Today (TS 6)               | TS 7 with `.yml` registered                                  | Workaround              |
| --------------------------------------------------------- | -------------------------- | ------------------------------------------------------------ | ----------------------- |
| "Format on Save" in a request file                        | formats                    | **stops formatting**, notification about multiple formatters | user setting only (`*`) |
| "Format Document" in a request file                       | formats                    | **prompt** to select a default formatter                     | user setting only (`*`) |
| "Format on Save" in other `.yml`, with another formatter  | formats                    | **stops formatting**, same notification                      | user setting only (`*`) |
| "Format Document" in other `.yml`, with another formatter | formats                    | **prompt**                                                   | user setting only (`*`) |
| Both in a request file, with another formatter            | prompt / notification      | the same, with Typescript as a third entry                   | -                       |
| Highlights of occurrences from another extension          | shown (outside of scripts) | **gone**                                                     | middleware (tested)     |
| Highlights within scripts, with another extension         | the ones of that extension | the ones of Typescript                                       | not needed              |
| Folding, outline, selection, completions, diagnostics     | see below                  | unchanged                                                    | -                       |

(`*`) `editor.defaultFormatter` for `yaml`. It is one setting for all `.yml` files of a workspace, and the extension only
formats the ones of collections.

- Neither the mapper nor middleware can prevent the second formatter: the prompt appears although the `Formatting` and
  `AutoInsert` bits are cleared, as the plan suggests, since feature bits filter responses, not the registration of
  providers. The server registers its formatter for every mapped file extension without a condition
  (`tsc/internal/lsp/server.go`, v7.1.2). A contribution can only be restricted by file extension, and request files are
  just `.yml`.
- For highlights, the middleware of the plan works (`null` instead of `[]`). The extension also registers a
  multi-document highlight provider, which would turn `null` into `[]`, but no such request was observed.
- The plan only registers `.yml` if a Yaml collection exists, so users without one are not affected.
- **Not tested:** real Yaml extensions (e.g. Prettier or the one of Red Hat), tier 2 with `.yml`, semantic tokens, code
  lenses and rename in Yaml files, and whether a setting of the TS 7 extension turns its formatter off for `yaml`.

### Decision: support Yaml collections and offer the setting

With this extension as default formatter for `yaml` on TS 7 and no other Yaml extension (scenario
`a5-real-default-formatter`):

- **Request files are formatted as today**, both with "Format Document" and "Format on Save".
- Other `.yml` files show the notification "Extension '...' is configured as formatter but it cannot format
  'YAML'-files" on every save with "Format on Save", and "Format Document" prompts. They have no formatter today either.

VS Code's own prompt lets users choose this once. Users of another Yaml formatter have the conflict in request files
already today. New for them is that other `.yml` files are affected too, until they configure a default formatter.

So the plan should:

- offer to set the default formatter in the workspace, if a TS 7.1+ server is used, a Yaml collection exists and no
  default formatter is configured for `yaml`. It should not be set without asking (nor via `configurationDefaults`), since
  other Yaml formatters would stop working.
- describe the limitation in the README,
- ask the Typescript team for a way to not register a formatter for mapped files.

### What the registration does on its own

Compared to VS Code **without** any Typescript (`a5-yaml-*`), registering `.yml` also removes folding (the empty response
replaces indentation folding) and VS Code's textual highlights, and it adds declarations of scripts to the outline.
These are no changes for users, because the TS 6 plugin does the same today. If they should be fixed on TS 7, this was
tested: middleware returns `null` for empty `textDocument/foldingRange` and `textDocument/documentHighlight` responses,
and the mapper clears the `FoldingRanges` and `DocumentSymbols` bits.

Folding in `.bru` files is also lost compared to no Typescript (`a5-bru-folding`). With the extension on TS 6, blocks
like `meta` can't be folded either (checked once, not part of the spike), so this is no change.

## Assumption 6: TS 6 language server

VS Code 1.151.1 with its built-in Typescript 6.0.3 and without the TS 7 extension (`npm run ts6`). Compared a
`tsconfig.json` without `contentMappers`, with the entry and the package missing, and with the package installed:

- No diagnostics in the `tsconfig.json` in any of them, also none from the JSON schema validation (with access to
  `schemastore.org`). A control with an unknown compiler option shows that errors would appear.
- The config is applied in all of them (`checkJs`), and the mapper is not started.
- **With the extension and its plugin**, hover and diagnostics in a `.bru` file are identical with and without the
  entry. So a config with the entry doesn't affect users who stay on TS 6.

The plugin variant used the build output that existed in the repository (`client/dist`, the plugin in
`node_modules`), not a fresh build.

## Assumption 7: quick fixes with several lines

TS 7.1.2 has only three kinds of quick fixes: imports, "Implement interface" and missing type annotations (only for
`isolatedDeclarations`, so not for virtual `.js`). "Implement interface" (for a JSDoc `@implements`) is therefore the
one that inserts several lines.

It works in all of these, with the same results in VS Code and `tsc --lsp`:

| Setup                                                           | Result                                                                     |
| --------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Class within a block                                            | Inserted within the block, indented like the surrounding code              |
| Block that consists of several spans (rewritten `require` path) | Works                                                                      |
| "Implement all unimplemented interfaces", classes in two blocks | Both blocks are changed                                                    |
| Script in a file of a Yaml collection                           | The inserted lines follow the indentation of the Yaml block                |
| File with CRLF line breaks                                      | VS Code keeps CRLF. The server returns LF only, also for plain `.js` files |

So the plan's middleware doesn't have to fix the indentation in Yaml scripts for this fix.

The inserted members are Typescript syntax (`a: string;`), which is reported as an error (`8010`, `2564`). A plain
`.js` file gets the same text, so this is not caused by the mapper. Whether TS 6 offers the fix in `.js` files was not
checked.

### Imports end up within blocks

The plan says: "Edits outside of verbatim spans are dropped by TS". That is only true for some edits:

- An edit that does not map into a single verbatim span drops all edits of that file, and the fix is not offered. This
  was read in the source of v7.1.2 (`tsc/internal/ls/change/tracker.go`), not tested.
- **Insertions at the top of the file are moved to the first verbatim span** on purpose (`InsertAtTopOfFile` in the same
  file), i.e. to the start of the first block.

So "Add import" writes `import { helper } from "./lib/helper";` into the first block, which is a syntax error (`1473`).
The same happens as part of "Implement interface", if a type has to be imported: the `import` is added to the first
block, even if the class is in another one, where the type then remains unknown (`Cannot find name`).

The same applies to `source.fixAll` (scenario `a7-fix-all`), which includes all missing imports. Users who run it on save
(`editor.codeActionsOnSave`) would get the `import` in their scripts without choosing a fix.

For issue 5: removing the import fixes is not enough. The middleware should remove **every code action that inserts an
`import` statement**, including the `source.*` actions. Auto imports of completions were not tested, the plan already removes them.

## Assumption 8: `tsconfig.json` without `allowJs`

With the mapper listed in the config, Bruno files are part of the project, are type checked and get the options of the
config, also with `allowJs` unset or `false`, without `include`, with `files` and with a `jsconfig.json`. The same in
`tsc -p`, `tsc --lsp` and VS Code.

This depends on the `// @ts-check` of the virtual code. Without it (and without `allowJs`), a Bruno file is not type
checked ([microsoft/TypeScript#66030](https://github.com/microsoft/TypeScript/issues/66030), still open). The plan
already adds it, so it must not be removed.

Without the opt-in, Bruno files are checked in the inferred project with its default options, as the plan says.

### `.js` files of such a collection

| Config (all without an error in the Bruno file)      | `bru`, `expect` etc. in a `.js` file, while a Bruno file is open |
| ---------------------------------------------------- | ---------------------------------------------------------------- |
| Mapper listed, `allowJs` or `checkJs`, or `jsconfig` | yes                                                              |
| Mapper listed, neither of them                       | **no**                                                           |
| Mapper not listed, `allowJs`                         | **no** (as in the plan)                                          |
| Mapper not listed, neither of them                   | yes                                                              |

Without `allowJs`, a `.js` file is not part of the configured project. It goes to the inferred project, while the Bruno
files stay in the configured one, so there is nothing that declares the globals. This is a gap for the row "`bru`,
`req`, `res`, `expect` in `.js` files" of the plan, which says "yes" for the npm package. The configs that the extension
creates set `allowJs`, so they are not affected.

## Assumption 9: additional context roots with their own config

Tested with the configs that the extension creates for a collection (which includes the folder, plus the mapper) and
for the folder.

| Config of the folder | Config of the collection | Script open, no Bruno file opened yet | While a Bruno file is open |
| -------------------- | ------------------------ | ------------------------------------- | -------------------------- |
| yes                  | with the mapper          | **no**                                | **no**                     |
| yes                  | none                     | **no**                                | **no**                     |
| none                 | none                     | **no**                                | yes                        |
| none                 | with the mapper          | **no**                                | yes                        |

- With its own config, the folder is a project without Bruno files. `tsc -p` on that config reports
  `Cannot find name 'bru'`, `tsc -p` on the config of the collection reports nothing.
- **Gap in the plan:** without a config for the folder, the globals are not there just because the collection includes
  it, as the row "Same for `additionalContextRoots`" suggests. In the editor, a Bruno file of the collection has to be
  opened first. A script _within_ the collection folder doesn't need that (control).
- **Existing users are affected:** the extension offers to create a config for these folders by default
  (`bru-as-code.suggestCreatingTsConfigsForCollections`). Not suggesting it on TS 7.1+ does not help those who already
  accepted.

### Alternatives

Both make the globals available without an open Bruno file, in VS Code, `tsc --lsp` and `tsc -p`.

**Recommended: the npm package provides an entry for `types`**, which is added to the config of the folder. With the
shipped types of assumption 2, it is the same file that the supplemental scripts reference:

```jsonc
"compilerOptions": { "types": ["@zentryc5t/bruno-content-mapper/globals-shipped"] }
```

- `expect` / `test` are typed, also if no type packages are installed (scenario `a9-shipped-types`).
- It also works in a project that contains Bruno files, and with another version of the types in the collection
  (`a9-shipped-types-with-bru`).
- The package has to be installed in the folder or a parent folder. So the extension should only add the entry to the
  configs that it creates (issue 6b), if that is the case. Without the package, it should not suggest a config for these
  folders on TS 7.1+.
- An existing `types` list has to be extended.
- Not tested: the entry in a project that is used with TS 6 and the plugin, which declares the same globals.

Without shipped types ([mapper/globals.d.ts](./mapper/globals.d.ts), `a9-alternative-types*`), `expect` / `test` are `any`
and `tsc -p` reports `TS2307` within the entry, if the types of `chai` and `mocha` are only installed in the collection.

Second option: the config of the folder lists the mapper too and includes the collection (`../collection/**/*`). It
needs the same package, but ties the folder to one collection, and its Bruno files belong to two projects.

## Bug in the current extension (not caused by the migration)

**Folding doesn't work in any Yaml file**, also outside of collections, once VS Code's Typescript features are active.
The cause is the contribution of the TS 6 plugin for `yaml` (`typescriptServerPlugins[].languages` in the
`package.json`): VS Code then asks the TS server for folding ranges of Yaml files, and the empty response replaces
indentation folding.

Checked once (not part of the spike), with an extension that only contributes
`{ "name": "no-such-plugin", "languages": ["yaml"] }`: after opening a `.js` file, "Fold All" folds nothing in `.yml` and
`.yaml` files, and VS Code's textual highlights of occurrences are gone. Without the contribution, both work. The user
setting `"[yaml]": { "editor.foldingStrategy": "indentation" }` restores folding, but not the highlights. This is
tracked in #600.

## Changes to the plan

The plan and the follow-up issues #586 to #591 were adjusted accordingly.

1. "What the mapper returns": the types of `expect` and `test` are shipped with the mapper, and the supplemental script
   only references the file that declares all globals (assumption 2).
2. No code for finding type packages is needed. Issue 3 adds the two dependencies, and says today that the types "come
   from the `chai` and `mocha` packages of the collection".
3. "Relative `require` paths are rewritten": extend to all relative module paths, incl. JSDoc types in comments.
4. "Expected behavior": add a row for collections without `@types` (always typed on TS 7).
5. "Errors in synthesized code": "ignore" directives work. Add to issue 5 that the middleware replaces a remaining
   `18080` with a helpful message (to be tested), and document the gap otherwise.
6. "Feature mapping": the middleware for highlights works. Add `textDocument/foldingRange` to issue 5: it is not needed
   for parity, but fixes #600 on TS 7, together with the highlights. The mapper has to clear the `FoldingRanges` bit for
   Yaml files (issue 3).
7. Formatting of Yaml files: add it to "Expected behavior". Issue 4 offers the default formatter and describes the
   limitation in the README. Ask the Typescript team for a way to not register a formatter for mapped files.
8. "Code fixes outside of code blocks": imports are moved into the first block instead of being dropped. The middleware
   has to remove every code action that inserts an `import`, including `source.fixAll` (issue 5). No indentation fix is
   needed for "Implement interface" in Yaml scripts.
9. "Expected behavior", row "`compilerOptions` without `allowJs`": they apply to Bruno files. Row "`bru`, `req`, `res`,
   `expect` in `.js` files": with the npm package only with `allowJs`, `checkJs` or a `jsconfig.json`.
10. "Expected behavior", row "Same for `additionalContextRoots`": "no" with an own config, otherwise only while a Bruno
    file is open. The npm package gets the `types` entry (issue 6a). Issue 6b adds it to created configs if the package is
    installed, and doesn't suggest a config for these folders on TS 7.1+ otherwise.

## Open points

- Assumptions 4 to 9 were only tested on Linux, which is enough for the acceptance criteria. They don't depend on absolute
  paths.
- Assumptions 8 and 9 were only tested with `.bru` files, not with Yaml collections. The Yaml case of assumption 7 uses
  the simplified Yaml mapping of the spike, without a wrapper around the block.
- Not covered by the spike: type checking and runtime objects in Yaml files, generated runtime definitions (the `.d.ts`
  is hand-written), `additionalContextRoots` and the LSP middleware apart from highlights and folding.
