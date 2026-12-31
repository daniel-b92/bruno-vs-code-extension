# Contributing

Thanks for your interest in contributing! This document explains how to set up the project and which checks run for pull requests.

## Setup

You need to have `Node.js` (the CI uses version 24) and `npm` installed. Run the following command to install the dependencies of all projects:

```bash
npm install && cd tsPlugin && npm install && cd ..
```

Before opening a pull request, run `npm run lint`, `npm run check-types`, `npm run compile`, `npm run test` and `npm run check-formatting`. If you added a changelog entry, also run `npm run check-changelog`. For changes that affect the Typescript plugin, also run `npm run compile-ts-plugin` and `npm run test-ts-plugin-bundle`. These are the same steps as in the `build-and-test` job of the CI. The CI also runs the tests on Windows and macOS (`test-windows` and `test-macos` jobs), so they must not depend on the platform (e.g. on `/` as path separator or on the exact events of file watchers). It also runs the [end-to-end tests](#end-to-end-tests) in a separate job.

## Project structure

The repository consists of several projects. Only the repository root (which is also the manifest of the published extension) and `tsPlugin` have their own `package.json` and lockfile. The dependencies of all other projects are declared in the root `package.json`. The projects are built via TypeScript project references and webpack, and tested via the Jest projects in the root `jest.config.js`.

- [client/](./client): the extension itself, which runs in the VS Code extension host (e.g. collection explorer, test explorer, running tests via the Bruno CLI).
- [server/](./server): the language server (e.g. diagnostics, completions, hovers, formatting).
- [shared/](./shared): code that is used by both `client` and `server`, e.g. parsing of collection files. Utilities for tests live in `shared/_testingUtils/`.
- [tsPlugin/](./tsPlugin): the Typescript language service plugin that makes code blocks in `.bru` and `yaml` collection files available to the Typescript server. It is published as a separate npm package, see its [Readme](./tsPlugin/README.md).
- [syntaxes/](./syntaxes): the TextMate grammars for syntax highlighting, see [Syntax highlighting](./CONVENTIONS.md#syntax-highlighting).
- [e2e/](./e2e): the [end-to-end tests](#end-to-end-tests) and their fixture workspace.
- [samples/](./samples): example collections for trying out the extension manually. They are not used by the automated tests.

## Running and debugging the extension

Open the repository in VS Code and start one of the launch configurations from [launch.json](./.vscode/launch.json) (Run and Debug view or `F5`). The extension is compiled first and then started in a new Extension Development Host window with the [samples](./samples) folder opened.

- `Debug Extension` attaches the debugger to the extension and to the language server. `Run Extension` starts it without debugging.
- `Debug Extension With local TS plugin` and `Run Extension With local TS plugin` use the local version of the Typescript plugin instead of the published npm package. This requires an additional manual change, see the [Readme of the plugin](./tsPlugin/README.md#debugging).

The extension writes logs to the output channels `BruAsCode` and `BruAsCode Language Server` (View > Output).

Tests can be run for all projects via `npm run test`, or for a single project via `npm run test-server`, `npm run test-shared`, `npm run test-ts-plugin` or `npm run test-syntaxes`.

The tests of the Typescript plugin import its sources. `npm run test-ts-plugin-bundle` runs the tests with the real Typescript server ([typescriptServer.test.ts](./tsPlugin/src/typescriptServer.test.ts)) against the bundle `tsPlugin/out/index.js` instead, which is the file that is loaded in production. It does not build the bundle, so run `npm run compile-ts-plugin` first. On Windows, run it in WSL, since `cmd` (which npm uses there by default, even within Git Bash) does not support the syntax for setting the environment variable. You can also skip it, since the CI runs it as well.

### End-to-end tests

`npm run test-e2e` creates the production build of the extension (`npm run package`, like for publishing), starts it in a real VS Code instance and runs the smoke tests in [e2e/src/](./e2e/src) on the workspace in [e2e/fixtures/workspace/](./e2e/fixtures/workspace). The settings of the test runner are defined in [vscode-test.config.mjs](./vscode-test.config.mjs).

- The tests run against the production build, since minifying the bundles can cause errors that don't occur in the development build. To debug a failing test with readable stack traces, temporarily replace `npm run package` with `npm run compile` in the `test-e2e` script.
- The first run downloads the current stable release of VS Code into `.vscode-test/`.
- VS Code needs a display. On Linux without one (e.g. on a server or in a sandbox), either run `npm run test-e2e-headless`, which starts VS Code without a window, or use `xvfb-run -a npm run test-e2e`, which provides a virtual display (the CI does this, since it is closer to a normal VS Code instance).

Unlike the Jest tests, which run outside of VS Code (`client` tests use a mock of the `vscode` module), they check that the parts are wired together, e.g. the activation, the contributions in the `package.json` and the communication with the language server. Keep them few and coarse: Anything that can be tested at a lower level belongs in the Jest tests. Since the startup and the loading of collections are asynchronous, wait for conditions (`waitFor`) instead of using fixed delays. Each test creates the collection files it needs in a new folder (`createTemporaryFolder` in [e2e/src/utils.ts](./e2e/src/utils.ts)), which is deleted after the test, see [Tests](./CONVENTIONS.md#tests).

VS Code has no API for reading the items of another extension's tree view or test controller. Therefore, `activate` returns [ExtensionTestApi](./client/src/testApi.ts), but only in `ExtensionMode.Test`.

### Mutation tests

`npm run test-mutation` runs [Stryker](https://stryker-mutator.io/) on [shared/fileParsing/](./shared/fileParsing): it makes small changes to the code (mutants) and checks whether the tests of the `shared` project fail. This takes about an hour. To test a single file, run `npx stryker run --mutate <path>`. The settings are defined in [stryker.config.json](./stryker.config.json).

The `Mutation tests` workflow does this once a week for `main`, not for pull requests. It records each run with [mutrends](https://github.com/daniel-b92/mutrends) and uploads it as the artifact `mutrends-run`, which is deleted after 90 days. To see how the mutants develop over time, copy the files from these artifacts to `.mutrends/archive/` in a clone of this repository, run `git fetch` and then `mutrends rebuild`.

## Conventions

The conventions for changes (changelog entries, tests, type checking, supporting both collection formats, formatting and generated syntax grammars) are described in [CONVENTIONS.md](./CONVENTIONS.md).

## Keeping your branch up to date

You don't need to update your branch every time `main` changes, even if GitHub shows that it is out of date. The maintainer does this right before merging. Please only update it yourself if there are merge conflicts.

For this to work, keep the option "Allow edits by maintainers" enabled in your pull request.

## Security checks

Code from this repository runs on the machines of everybody working on it (e.g. on `npm install`, when running npm scripts, or when opening the repository in VS Code), and in the extension that users install. So besides building and testing, the CI runs a few security checks on every pull request. Most of them are allowlists: if your change really needs one of the restricted things, it is not forbidden. Extend the allowlist as described below and **explain in the pull request description why it is needed**.

Any change to the checks themselves (everything in `.github/` and `eslint.config.ts`) is a sensitive change in itself (see the next section) and is reviewed accordingly.

### Sensitive files (`Sensitive files` workflow)

This check fails if a pull request changes files that can execute code automatically on a developer machine. For example:

- `package.json` and `package-lock.json` files, `.npmrc`
- config files that are executed by tools (`*.config.js`, `*.config.ts`, `tsconfig*.json`, `.prettierrc*`)
- editor and AI agent configuration (`.vscode/`, `*.code-workspace`, `.devcontainer/`, `.claude/`, `.agents/`, `.codex/`, `.cursor/`, `.gemini/`, `CLAUDE.md`, `CLAUDE.local.md`, `AGENTS.md`, `GEMINI.md`, `.cursorrules`, `.mcp.json`; also within subfolders), as well as `CONVENTIONS.md` (which `AGENTS.md` and `CLAUDE.md` make AI agents read) and `CONTRIBUTING.md` (which `AGENTS.md` tells AI agents to read)
- CI configuration and git settings (`.github/`, `.gitmodules`, `.husky/`)

The complete list is in [sensitive-files.yml](.github/workflows/sensitive-files.yml).

**A failure here is expected and does not block your pull request.** It only tells the maintainer to review these files with extra care. You don't need to do anything, except explaining in the pull request description why the change is needed. It helps to keep changes to these files in separate, small pull requests.

### Install scripts (`supply-chain-checks` job)

Dependencies with install scripts run arbitrary code on `npm install`. The check fails if a lockfile contains a package with an install script that is not in the allowlist, or if one of the repository's own `package.json` files defines a script that npm runs on install (e.g. `postinstall` or `prepare`).

If a new dependency really needs its install script, add the package name to `allowedPackagesWithInstallScripts` in [checkInstallScripts.mjs](.github/scripts/checkInstallScripts.mjs). Prefer dependencies without install scripts where possible.

### Lockfiles (`supply-chain-checks` job)

`npm run check-lockfiles` uses [lockfile-lint](https://www.npmjs.com/package/lockfile-lint) to check all tracked `package-lock.json` files and make sure that all dependencies are downloaded via HTTPS from the npm registry, with a complete `sha512` integrity hash, and that the downloaded package matches the package name in the lockfile. You can run it locally as well.

- Dependencies from git repositories, other registries or URLs are not accepted.
- If a dependency uses an npm alias (e.g. `"string-width-cjs": "npm:string-width@^4.2.0"`), add the alias to `allowedPackageNameAliases` in [checkLockfiles.mjs](.github/scripts/checkLockfiles.mjs), in the format `<alias>:<package name>`.

The job also installs the dependencies of the root project and `tsPlugin` (without running install scripts) and runs `npm audit signatures` for each of them, which verifies the registry signatures of all installed packages.

### Dependency review (`dependency-review` job)

Fails if a pull request adds dependencies with known vulnerabilities. Choose a version without the vulnerability, or a different package.

### Hidden Unicode characters (`supply-chain-checks` job)

Fails if a file contains invisible or direction-changing Unicode characters (e.g. zero-width spaces, bidirectional control characters, unusual variation selectors or characters from private use areas). These can make code look different from what it actually does. Emojis are fine, including single variation selectors after emojis (e.g. in `⚠️`), keycap emojis and zero width joiners within emoji sequences.

Usually, the characters were added by accident and can be removed. If a file really needs to contain one of them (e.g. as test data), use an escape sequence (e.g. `\uFEFF`) instead of the character itself if possible. Otherwise, add the file with the allowed code points to `allowedCharactersPerFile` in [checkHiddenUnicode.mjs](.github/scripts/checkHiddenUnicode.mjs).

### Restricted modules and APIs (`npm run lint`)

ESLint does not allow modules and APIs that can spawn processes, access the network or execute code dynamically in TypeScript files. (JavaScript files such as config files are not linted, but are covered by the sensitive files check above.) This includes Node.js modules like `child_process`, `http`, `https`, `net` and `vm`, packages like `axios` or `execa`, the global `fetch`, `eval` and `new Function`, as well as `require()` or `import()` without a string literal.

If a file really needs one of the modules, allow it only for that file via `getAllowedSensitiveImportsConfig(...)` in [eslint.config.ts](eslint.config.ts), like it is done for spawning the Bruno CLI in `spawnChildProcess.ts`. Keep this kind of code in as few files as possible.

### Workflows (`workflow-security-checks` job)

[zizmor](https://docs.zizmor.sh/) checks the GitHub Actions workflows for security issues. When adding or updating an action, reference it by its full commit SHA with the version as a comment (e.g. `uses: actions/checkout@<sha> # v5.1.0`). Dependabot keeps these references up to date.

### Code scanning (`CodeQL` workflow)

[CodeQL](https://codeql.github.com/) analyzes the TypeScript code and the GitHub Actions workflows with the `security-extended` queries (e.g. command injection, path traversal, regular expressions prone to ReDoS). It runs on every pull request, on pushes to `main` and once a week. Findings are shown in the "Security" tab of the repository and as annotations on the pull request. If a finding is a false positive, dismiss it in the "Security" tab with a reason instead of changing the workflow.
