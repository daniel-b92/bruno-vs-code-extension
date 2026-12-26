# Results: vscode (linux)

- os: Linux 7.0.0-56-generic (linux-x64)
- node: v24.23.0
- vscode: 1.151.1
- typescript7Extension: 1.1.0
- typescript: 7.1.2

## a1-native-path (assumption 1): Native absolute path (with space, apostrophe, parentheses, `&` and `ü`)

- PASS [claim] only the deliberate wrong type is reported, so `bru` / `req` are known and typed
- PASS [claim] hover shows the type from `bruno-runtime.d.ts`
- PASS [claim] definition leads to `bruno-runtime.d.ts`

## a1-forward-slashes (assumption 1): Absolute path with forward slashes (differs from the native form on Windows only)

- PASS [claim] only the deliberate wrong type is reported, so `bru` / `req` are known and typed
- PASS [claim] hover shows the type from `bruno-runtime.d.ts`
- PASS [claim] definition leads to `bruno-runtime.d.ts`

## a1-backslashes (assumption 1): Absolute path with backslashes (the native form on Windows)

- PASS [claim] only the deliberate wrong type is reported, so `bru` / `req` are known and typed
- PASS [claim] hover shows the type from `bruno-runtime.d.ts`
- PASS [claim] definition leads to `bruno-runtime.d.ts`

## a1-wrong-path (assumption 1): Control: path of a file that does not exist

- PASS [control] with a wrong path, the runtime objects are unknown
- INFO [info] what the user would see for a wrong path

    ```json
    [
      {
        "line": 7,
        "code": 2304,
        "message": "Cannot find name 'bru'."
      },
      {
        "line": 8,
        "code": 2304,
        "message": "Cannot find name 'req'."
      },
      {
        "line": 9,
        "code": 2304,
        "message": "Cannot find name 'bru'."
      },
      {
        "line": 0,
        "code": 18080,
        "message": "Virtual code produced by the content mapper 'spike.bruno-mapper-spike[0] (@spike/bruno-content-mapper@0.0.1)' has problems with no corresponding location in this file."
      },
      {
        "line": 0,
        "code": 18080,
        "message": "Virtual code produced by the content mapper 'spike.bruno-mapper-spike[0] (@spike/bruno-content-mapper@0.0.1)' has problems with no corresponding location in this file."
      }
    ]
    ```


## a2-other-files (assumption 2): `expect` / `test` in a `.js` file, while a Bruno file is open and after closing it

- PASS [claim] no error in the Bruno file
- PASS [claim] `expect`, `test` and `bru` are typed in the `.js` file while the Bruno file is open
- PASS [claim] they are gone after closing the Bruno file (the plan predicts "only while a Bruno file is open")

## a2-alt-shared-other-files (assumption 2): Alternative 2: `expect` / `test` in a `.js` file

- PASS [claim] no error in the Bruno file
- PASS [claim] `expect`, `test` and `bru` are typed in the `.js` file while the Bruno file is open
- PASS [claim] they are gone after closing the Bruno file (the plan predicts "only while a Bruno file is open")

## a2-many-files (assumption 2): 100 Bruno files with identical declarations in one collection

- PASS [claim] no error in any file and the hover of `expect` contains `Chai.`

## a2-control-const (assumption 2): Control: `declare const` instead of `declare var` (a real duplicate)

- PASS [control] the duplicate declarations are reported

## a2-two-collections (assumption 2): Two collections with the same type versions in separate `node_modules`

- PASS [claim] no error in any file and the hover of `expect` contains `Chai.`

## a2-two-versions (assumption 2): Two collections with different versions of `@types/chai` / `@types/mocha`

- PASS [claim] no error in any file and the hover of `expect` contains `Chai.`

## a2-no-types (assumption 2): Collection without `@types/chai` / `@types/mocha`

- **FAIL** [claim] no error in any file and the hover of `expect` contains `Chai.`

    ```json
    {
      "openedFiles": 2,
      "checkedFiles": 2,
      "filesWithErrors": 2,
      "filesWithUntypedExpect": 2,
      "examples": [
        {
          "file": "a/request0.bru",
          "errors": [
            {
              "line": 0,
              "code": 18080,
              "message": "Virtual code produced by the content mapper 'spike.bruno-mapper-spike[0] (@spike/bruno-content-mapper@0.0.1)' has problems with no corresponding location in this file."
            }
          ],
          "expectHover": "```typescript\nvar expect: () => any\n```\n"
        }
      ]
    }
    ```


## a2-mixed (assumption 2): One collection with the type packages, one without

- **FAIL** [claim] no error in any file and the hover of `expect` contains `Chai.`

    ```json
    {
      "openedFiles": 4,
      "checkedFiles": 4,
      "filesWithErrors": 2,
      "filesWithUntypedExpect": 0,
      "examples": [
        {
          "file": "b/request0.bru",
          "errors": [
            {
              "line": 0,
              "code": 18080,
              "message": "Virtual code produced by the content mapper 'spike.bruno-mapper-spike[0] (@spike/bruno-content-mapper@0.0.1)' has problems with no corresponding location in this file."
            }
          ],
          "expectHover": "```typescript\nvar expect: (val: any, message?: string) => Chai.Assertion\n```\n"
        }
      ]
    }
    ```


## a2-mixed-untyped-first (assumption 2): One collection without the type packages (opened first), one with them

- **FAIL** [claim] no error in any file and the hover of `expect` contains `Chai.`

    ```json
    {
      "openedFiles": 4,
      "checkedFiles": 4,
      "filesWithErrors": 2,
      "filesWithUntypedExpect": 4,
      "examples": [
        {
          "file": "a/request0.bru",
          "errors": [
            {
              "line": 0,
              "code": 18080,
              "message": "Virtual code produced by the content mapper 'spike.bruno-mapper-spike[0] (@spike/bruno-content-mapper@0.0.1)' has problems with no corresponding location in this file."
            }
          ],
          "expectHover": "```typescript\nvar expect: () => any\n```\n"
        },
        {
          "file": "b/request0.bru",
          "errors": [],
          "expectHover": "```typescript\nvar expect: () => any\n```\n"
        }
      ]
    }
    ```


## a2-ata-no-types (assumption 2): Collection without the type packages, with automatic type acquisition

- PASS [claim] no error in any file and the hover of `expect` contains `Chai.`

## a2-ata-mixed-untyped-first (assumption 2): Collection without the type packages (opened first), one with them, with automatic type acquisition

- PASS [claim] no error in any file and the hover of `expect` contains `Chai.`

## a2-alt-nocheck-untyped-first (assumption 2): Alternative 1: `// @ts-nocheck` in the supplemental script, collection without types first

- INFO [info] no error in any file and the hover of `expect` contains `Chai.`

    ```json
    {
      "openedFiles": 4,
      "checkedFiles": 4,
      "filesWithErrors": 0,
      "filesWithUntypedExpect": 4,
      "examples": [
        {
          "file": "a/request0.bru",
          "errors": [],
          "expectHover": "```typescript\nvar expect: () => any\n```\n"
        },
        {
          "file": "b/request0.bru",
          "errors": [],
          "expectHover": "```typescript\nvar expect: () => any\n```\n"
        }
      ]
    }
    ```


## a2-alt-shared-no-types (assumption 2): Alternative 2 (same declarations in all files): no type packages, so `any`

- PASS [claim] no error in any file and the hover of `expect` contains `() => any`

## a2-ata-alt-shared-no-types (assumption 2): Alternative 2 without type packages, with automatic type acquisition

- PASS [claim] no error in any file and the hover of `expect` contains `Chai.`

## a2-alt-shared-mixed (assumption 2): Alternative 2: collection without types (opened first), all use the types of the other one

- PASS [claim] no error in any file and the hover of `expect` contains `Chai.`

## a2-alt-shared-two-versions (assumption 2): Alternative 2: different versions, all use the types of the first collection

- PASS [claim] no error in any file and the hover of `expect` contains `Chai.`

## a3-require (assumption 3): `require` with paths rewritten to be relative to the Bruno file

- PASS [claim] main.bru: relative path without extension (`./lib/helper`) is resolved and typed
- PASS [claim] main.bru: relative path with extension (`./lib/helper.js`) is resolved and typed
- PASS [claim] main.bru: directory with `index.js` (`./lib/folder`) is resolved and typed
- PASS [claim] main.bru: ES module syntax (`./lib/esm`) is resolved and typed
- PASS [claim] main.bru: JSON file (`./lib/data.json`) is resolved and typed
- PASS [claim] main.bru: folder outside of the collection (`../shared/util`) is resolved and typed
- PASS [claim] main.bru: package with types in `node_modules` (`typed-package`) is resolved and typed
- PASS [claim] main.bru: package that only has `@types` (`chai`) is resolved and typed
- INFO [info] main.bru: package without any types (`untyped-package`) is resolved and typed

    ```json
    "Could not find a declaration file for module 'untyped-package'. '/tmp/claude-1000/bruno-spike-*/ws/node_modules/untyped-package/index.js' implicitly has an 'any' type.\n  Try `npm i --save-dev @types/untyped-package` if it exists or add a new declaration (.d.ts) file containing `declare module 'untyped-package';`"
    ```

- PASS [claim] main.bru: `require` within a callback is typed
- PASS [claim] main.bru: no further errors
- PASS [claim] main.bru: hover shows the signature from the required file
- PASS [claim] main.bru: definition leads into the required file
- PASS [claim] main.bru: definition on the path string leads to the required file
- PASS [claim] nested.bru: relative path without extension (`./lib/helper`) is resolved and typed
- PASS [claim] nested.bru: relative path with extension (`./lib/helper.js`) is resolved and typed
- PASS [claim] nested.bru: directory with `index.js` (`./lib/folder`) is resolved and typed
- PASS [claim] nested.bru: ES module syntax (`./lib/esm`) is resolved and typed
- PASS [claim] nested.bru: JSON file (`./lib/data.json`) is resolved and typed
- PASS [claim] nested.bru: folder outside of the collection (`../shared/util`) is resolved and typed
- PASS [claim] nested.bru: package with types in `node_modules` (`typed-package`) is resolved and typed
- PASS [claim] nested.bru: package that only has `@types` (`chai`) is resolved and typed
- INFO [info] nested.bru: package without any types (`untyped-package`) is resolved and typed

    ```json
    "Could not find a declaration file for module 'untyped-package'. '/tmp/claude-1000/bruno-spike-*/ws/node_modules/untyped-package/index.js' implicitly has an 'any' type.\n  Try `npm i --save-dev @types/untyped-package` if it exists or add a new declaration (.d.ts) file containing `declare module 'untyped-package';`"
    ```

- PASS [claim] nested.bru: `require` within a callback is typed
- PASS [claim] nested.bru: no further errors
- PASS [claim] nested.bru: hover shows the signature from the required file
- PASS [claim] nested.bru: definition leads into the required file
- PASS [claim] nested.bru: definition on the path string leads to the required file
- INFO [info] compiler options of the inferred project

    ```json
    {
      "allowJs": true,
      "allowImportingTsExtensions": true,
      "allowNonTsExtensions": true,
      "jsx": 4,
      "module": 99,
      "moduleResolution": 100,
      "resolveJsonModule": true,
      "strictFunctionTypes": true,
      "strictNullChecks": true,
      "sourceMap": true,
      "target": 13
    }
    ```


## a3-control-no-rewrite (assumption 3): Control: paths not rewritten

- PASS [control] nested.bru: without rewriting, a path relative to the collection root does not resolve
- INFO [info] compiler options of the inferred project

    ```json
    {
      "allowJs": true,
      "allowImportingTsExtensions": true,
      "allowNonTsExtensions": true,
      "jsx": 4,
      "module": 99,
      "moduleResolution": 100,
      "resolveJsonModule": true,
      "strictFunctionTypes": true,
      "strictNullChecks": true,
      "sourceMap": true,
      "target": 13
    }
    ```


## a3-other-module-paths (assumption 3): Paths relative to the collection root that are not `require` calls with a string literal

- INFO [info] errors of a nested file, if only `require("...")` is rewritten

    ```json
    [
      {
        "line": 7,
        "code": 2307,
        "message": "Cannot find module './lib/helper' or its corresponding type declarations."
      },
      {
        "line": 8,
        "code": 2307,
        "message": "Cannot find module './lib/helper' or its corresponding type declarations."
      },
      {
        "line": 9,
        "code": 2307,
        "message": "Cannot find module './lib/helper' or its corresponding type declarations."
      }
    ]
    ```

