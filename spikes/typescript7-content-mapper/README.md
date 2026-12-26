# Spike: minimal content mapper for Typescript 7 (#585)

Throwaway code for testing the assumptions 1 to 9 of the Typescript 7 migration plan (attached to #424).
It is not part of the extension. **The results are in [FINDINGS.md](./FINDINGS.md).**

## Running it

Needs Node 24 and, for the VS Code runner, a VS Code version of 1.126 or newer. All commands are run in this folder.

```sh
npm run setup   # installs TS 7.1.2 and the type packages of the test collections
npm run lsp     # scenarios against `tsc --lsp`, without VS Code (< 2 minutes)
npm run tsc     # scenarios of assumptions 2, 4, 8 and 9 with `tsc -p` and a `tsconfig.json` (< 1 minute)
npm run vscode  # scenarios in VS Code with the TS 7 extension (several minutes, assumption 5 alone takes ~10)
npm run ts6     # assumption 6: VS Code with its built-in TS 6 server (~2 minutes)
npm run yaml-real  # assumption 5 with this extension: TS 6 (today) compared to TS 7 (~8 minutes)
```

A scenario ID or a prefix of it selects scenarios, e.g. `npm run lsp -- a2-mixed` (for `ts6` without the leading
`a6-`, e.g. `npm run ts6 -- plugin`). The reports in [results/](./results) of the assumptions 4, 5 and 7 to 9 are from
runs with such a prefix, e.g. `npm run vscode -- a9`. `yaml-real` and the
`plugin-*` scenarios of `ts6` load the extension of this repository, so run `npm run compile` and `npm run compile-ts-plugin` in
the repository root first. The reports are written to
[results/](./results) as `<runner>-<platform>.md` (and `.json`). **A failed check is not necessarily a broken setup:**
`FAIL` means that the expectation of the plan did not hold, see [FINDINGS.md](./FINDINGS.md) for the expected ones.

| Variable              | Effect                                                                                                                |
| --------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `SPIKE_ATA=true`      | Also runs the `a2-ata-*` scenarios with automatic type acquisition. Needs `npm` in the `PATH` and network access.     |
| `SPIKE_RUNTIME_DIR`   | Folder for `bruno-runtime.d.ts` (default: a temporary folder next to the workspace), e.g. on another drive.           |
| `VSCODE_PATH`         | Executable of an installed VS Code (e.g. `.../Microsoft VS Code/Code.exe`). Without it, the latest one is downloaded. |
| `TS7_EXTENSION_PATH`  | Folder of the TS 7 extension. Without it, `~/.vscode/extensions` or the Marketplace is used.                          |
| `SPIKE_HEADLESS=true` | VS Code runs without a window (Linux only).                                                                           |

### On Windows

Done for the assumptions 1 to 3 in a [GitHub workflow](https://github.com/daniel-b92/bruno-vs-code-extension/actions/runs/51931897833), see
[spike-585-windows.yml](../../.github/workflows/spike-585-windows.yml). It runs on every push to the branch
`spike/issue-585-windows` and compares the results with the ones from Linux (`node harness/compareWithLinux.js`).

For testing the shipped types on another drive than the workspace, set `TEMP` to a folder on that drive and run
`npm run lsp -- a2-shipped-no-types`.

### In a sandbox without a display (Linux)

```sh
mkdir -p $TMPDIR/xdg && chmod 700 $TMPDIR/xdg
XDG_RUNTIME_DIR=$TMPDIR/xdg SPIKE_HEADLESS=true VSCODE_PATH=/usr/share/code/code npm run vscode
```

## Layout

| Path                                                               | Content                                                                                               |
| ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| [mapper/transform.js](./mapper/transform.js)                       | `.bru` content to virtual `.js`, mappings and supplemental script, with switches for variants         |
| [mapper/server.js](./mapper/server.js)                             | JSON-RPC server of the content mapper protocol                                                        |
| [mapper/globals-shipped.d.ts](./mapper/globals-shipped.d.ts)       | All globals, with the types that are dependencies of the mapper (recommended for assumptions 2 and 9) |
| [mapper/globals.d.ts](./mapper/globals.d.ts)                       | Entry for `types` of a `tsconfig.json` without Bruno files (alternative of assumption 9)              |
| [harness/scenarios.js](./harness/scenarios.js)                     | **The test cases** of 1 to 4, shared by all runners, with all file contents as strings                |
| [harness/projectScenarios.js](./harness/projectScenarios.js)       | **The test cases** of 7 to 9 (quick fixes and `tsconfig.json` setups)                                 |
| [harness/textEdits.js](./harness/textEdits.js)                     | Applies the edits of quick fixes like a client                                                        |
| [harness/lspClient.js](./harness/lspClient.js)                     | Drives `tsc --lsp` like the TS 7 extension does                                                       |
| [harness/runTsc.js](./harness/runTsc.js)                           | The `tsc -p` runner                                                                                   |
| [vscode/yamlScenarios.js](./vscode/yamlScenarios.js)               | Test cases of assumption 5, which only run in VS Code                                                 |
| [vscode/workbench.js](./vscode/workbench.js)                       | Reads the user interface of VS Code over the debugging protocol (prompts, highlights)                 |
| [vscode/runTs6.js](./vscode/runTs6.js)                             | Runner and test cases of assumption 6                                                                 |
| [vscode/runYamlReal.js](./vscode/runYamlReal.js)                   | Runner of assumption 5 with the extension of this repository                                          |
| [vscode/standInExtension/](./vscode/standInExtension/extension.js) | Plays another extension for Yaml files                                                                |
| [vscode/extension/](./vscode/extension/extension.js)               | Test extension that calls `registerContentMappers`, like tier 1 of the plan                           |
| [vscode/suite.js](./vscode/suite.js)                               | Runs a scenario within the extension host                                                             |
| [collection-deps/](./collection-deps)                              | The type packages that the collections of the test workspaces get, in two versions                    |

## How to read the checks

- `claim`: an expectation of the plan (or of one of the alternatives).
- `control`: proves that a scenario can detect a failure at all.
- `info`: only records what happens.

Every Bruno file and script of a scenario contains a deliberate type error (the "canary"). A file only counts as
error-free, if the canary was reported, i.e. if the file has really been type checked.

The test workspaces are created in the temporary folder of the system, so that neither the `tsconfig.json` nor the
`node_modules` of this repository can affect the results.

## Writing further scenarios

- A scenario with `installMapper` gets the mapper as a package in the `node_modules` of its workspace, so that the
  `tsconfig.json` files in its `files` can list it in `contentMappers`.
- `extensions` changes the mapped file extensions (default `[".bru"]`).
- Besides hovers and diagnostics, the drivers offer `codeActions` and `applyEdits`. `projectOf` (the config of a file's
  project) only exists with `tsc --lsp`.
- With a `tsc` property, a scenario also runs with `tsc -p` and the listed configs.

## Limits of the mapper

Only what the assumptions need: mainly `.bru` files, only `script:*` and `tests` blocks (found by a regular
expression), one wrapper for all blocks, a hand-written `bruno-runtime.d.ts` instead of generated definitions and
relative `require` paths only as string literals in quotes. For Yaml files (only for assumption 5), it maps the lines
of `code: |-` blocks.
