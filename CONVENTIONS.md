# Conventions

These conventions apply to all changes in this repository. For the setup, the project structure and the checks that run for pull requests, see [CONTRIBUTING.md](./CONTRIBUTING.md).

## Changelog

If your change is noticeable for users of the published extension (e.g. new or changed diagnostics, completions, hovers, syntax highlighting, collection explorer or test explorer behavior, fixed bugs), add an entry as a new file in [changelog.d/](./changelog.d). Refactorings, renames, test changes, tooling and documentation need no entry, and neither do changes that only take effect behind a feature toggle that can only be enabled in development mode.

Don't edit [CHANGELOG.md](./CHANGELOG.md) directly. The entries are merged into it on release, so that pull requests don't cause merge conflicts for each other.

- Name the file after the change, with a suffix for its type: `<short-description>.fix.md` for fixes and small improvements, `<short-description>.feature.md` for larger new functionality (e.g. `one-character-keys.fix.md`).
- The file contains only the entry, as a Markdown bullet without headings or blank lines, e.g. `- Fix highlighting of one-character keys in dictionary blocks.`
- Write one bullet per change, starting with a verb (e.g. "Fix an issue that caused ...", "Add support for ...", "Show a warning ..."). Put file names, block names and similar in backticks.
- If there is already an entry in `changelog.d/` for the same change, extend it instead of adding a second one. Leave the entries of other changes as they are.
- Use `npm run check-changelog` to check the file names and the format. The CI runs it as well, but it can't detect missing entries.

When preparing a release, run `npm run prepare-changelog -- <version>` (e.g. `2.5.0`). It moves all entries into a new version section in `CHANGELOG.md` and deletes their files. Then review the new section as a whole, e.g. shorten, reorder or combine entries.

## Tests

- Keep test code as clean as production code. Before writing a helper (mock builder, fixture factory, ...), check whether one already exists that you can reuse or extend.
- Shared test utilities live in `shared/_testingUtils/` (exported by its `index.ts`). If a helper would also be useful in another test, even in a different package, move it there instead of copying it. `shared` tests import it with a relative path (`../_testingUtils`), `server` tests via `@global_shared/_testingUtils` (the wildcard path mapping `@global_shared/*` → `shared/*`). Don't export test helpers from the main `shared/index.ts`, it is reserved for production code.
- Within a test file, put file-local helpers at the bottom, after the tests.
- Tests for parsing must define the parsed file content (e.g. Bru or Yaml documents) as a string inside the test. Don't read files from `samples/` or other fixture files on disk.
- Jest only transpiles the code and does not report type errors in tests. They are only caught by `npm run check-types`.

### Test levels

Write tests at the lowest level that can show the behavior. Apart from the end-to-end tests, they are `*.test.ts` files that are run by Jest.

- **Pure unit tests**: for functions that take strings or objects as input, e.g. the parsing utilities in [shared/fileParsing/](./shared/fileParsing).
- **Handler-level tests**: the default for diagnostics, completions, hovers and quick fixes in `server`, so testing only a helper that they use is not enough. Pass the document content as a string and check the result of a `handle*Request` function or of a diagnostics provider (`determineDiagnosticsFor*` functions for `bru`, `YamlFormatDiagnosticsProvider` for `yaml`). Stub the collection item provider with `createItemProviderStub` or `createCollectionWithItems` from `shared/_testingUtils`. For completions and hovers in collection files, there are also `requestCompletions` and `requestHover` in [languageRequestTestUtils.ts](./server/src/shared/_testingUtils/languageRequestTestUtils.ts).
- **File system tests**: use real files in temporary directories (`useTemporaryDirectories` from `shared/_testingUtils`), but only for behavior that depends on the file system or on file watchers, e.g. in [shared/fileSystemCache/](./shared/fileSystemCache) and for the collection explorer actions in `client`. Wait for expected changes with `waitUntil` instead of fixed delays.
- **TS plugin tests**: by default, use the language service with a mocked host (`createLanguageServiceWithPlugin` from [tsPlugin/src/_testingUtils/](./tsPlugin/src/_testingUtils)). The real TS server ([typescriptServer.test.ts](./tsPlugin/src/typescriptServer.test.ts)) is only for behavior that depends on its project service or file watchers.
- **`client` tests**: use the `vscode` mock in [client/src/\_\_mocks\_\_/vscode.ts](./client/src/__mocks__/vscode.ts) and extend it where needed. Further helpers (e.g. for settings or the test controller) are in [client/src/_testingUtils/](./client/src/_testingUtils).
- **Grammar tests**: for syntax highlighting of `yaml` collection files, `.bru` files and the generated grammars, in [syntaxes/](./syntaxes). [tokenize.ts](./syntaxes/_testingUtils/tokenize.ts) provides the scopes of the tokens (`tokenizeYaml` for `yaml` content, `tokenizeBru` for `.bru` content) and the highlighted languages per line for `yaml` content (`getLanguagesPerLine`).
- **End-to-end tests**: run the extension in a real VS Code instance, see [End-to-end tests](./CONTRIBUTING.md#end-to-end-tests). They are only for the wiring between the parts and are kept few. Their helpers (e.g. `waitFor`, `createTemporaryFolder`) are in [e2e/src/utils.ts](./e2e/src/utils.ts).
    - They define the content of the files that they test as strings as well, even though VS Code needs to open a workspace before they run. The static workspace in [e2e/fixtures/workspace/](./e2e/fixtures/workspace) only contains what must exist on startup (the collection roots, which also trigger the activation, and the VS Code settings in `.vscode/settings.json`). Each test creates the files it needs with `createTemporaryFolder` and only checks its own files, so that the tests don't depend on each other.

## Type checking

Use `npm run check-types`, not `tsc -p <project>` or `tsc --noEmit` for `client` or `server`. Both projects reference `shared` as a TypeScript project, so a direct call could use its possibly outdated build output from `shared/out` instead of its sources.

## Supporting both collection formats

- Code that handles both collection formats (Bru and Yaml) should not fall back to one of them (e.g. default parameter values like `format = CollectionFormat.Bru`). Require the format explicitly and handle the case where it cannot be determined, e.g. by returning early with an error.
- The language server routes each request to the implementation of `FileTypeLanguageFeatures` for the file type (`BruLanguageFeatures`, `YamlLanguageFeatures` and `JsLanguageFeatures`), see [fileTypeLanguageFeatures.ts](./server/src/shared/languageFeatures/fileTypeLanguageFeatures.ts). A new language feature in the server is added as a method of this interface and implemented for every file type, with an explicit empty implementation where it doesn't apply (e.g. diagnostics for JS files). Don't branch on the file type in `server/src/server.ts`.
- Parsing utilities that are specific to one format live in `shared/fileParsing/external/bruFormat/` or `shared/fileParsing/external/yamlFormat/`. Utilities that handle both formats (e.g. by dispatching on the file extension or the collection format) live in `shared/fileParsing/external/shared/`. If a utility in a format-specific folder starts supporting both formats, move it there.

## Formatting

Format the files you changed with `npx prettier --write <files>`. Don't reformat files that your change doesn't touch.

`npm run check-formatting` checks that all files in the repository are formatted, except for the ones in `.prettierignore` (e.g. the sample collections). The CI runs it as well.

## Syntax highlighting

The grammars in [syntaxes/](./syntaxes) are maintained by hand (e.g. [bru.tmLanguage.json](./syntaxes/bru.tmLanguage.json) for `.bru` files), except for the grammars that highlight embedded content in `yaml` collection files (the `syntaxes/yaml-*.injection.json` files). Those are **generated**, so don't edit them directly:

1. Change the sources in [syntaxes/generation/](./syntaxes/generation).
2. Run `npm run generate-syntaxes` to regenerate the JSON files, and commit them together with your changes.

`npm run test-syntaxes` fails if a generated file is out of date or is not contributed in the `package.json`. If you add a grammar, register it in `generatedGrammars.ts` and contribute it in the `package.json`. If your change uses a new embedded language, declare it in the `package.json` as well.
