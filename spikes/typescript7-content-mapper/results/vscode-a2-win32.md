# Results: vscode-a2 (win32)

- os: Windows_NT 10.0.26100 (win32-x64)
- node: v24.24.0
- vscode: 1.151.1
- typescript7Extension: 1.1.0
- typescript: 7.1.2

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

## a2-alt-shared-mixed (assumption 2): Alternative 2: collection without types (opened first), all use the types of the other one

- PASS [claim] no error in any file and the hover of `expect` contains `Chai.`

## a2-alt-shared-two-versions (assumption 2): Alternative 2: different versions, all use the types of the first collection

- PASS [claim] no error in any file and the hover of `expect` contains `Chai.`

## a2-shipped-many-files (assumption 2): Alternative 3 (types shipped with the mapper): 100 Bruno files

- PASS [claim] no error in any file and the hover of `expect` contains `Chai.`

## a2-shipped-no-types (assumption 2): Alternative 3 (types shipped with the mapper): collection without type packages

- PASS [claim] no error in any file and the hover of `expect` contains `Chai.`

## a2-shipped-mixed-untyped-first (assumption 2): Alternative 3 (types shipped with the mapper): collection without types (opened first), one with them

- PASS [claim] no error in any file and the hover of `expect` contains `Chai.`

## a2-shipped-two-versions (assumption 2): Alternative 3 (types shipped with the mapper): two collections with different versions

- PASS [claim] no error in any file and the hover of `expect` contains `Chai.`

## a2-shipped-only-chai (assumption 2): Alternative 3 (types shipped with the mapper): only `@types/chai` is installed

- PASS [claim] no error in any file and the hover of `expect` contains `Chai.`

## a2-shipped-only-chai-vs-shared (assumption 2): Alternative 2, for comparison: only `@types/chai` is installed

- INFO [info] no error in any file and the hover of `expect` contains `Chai.`

    ```json
    {
      "openedFiles": 2,
      "checkedFiles": 2,
      "filesWithErrors": 2,
      "filesWithUntypedExpect": 0,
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
          "expectHover": "```typescript\nvar expect: (val: any, message?: string) => Chai.Assertion\n```\n"
        }
      ]
    }
    ```


## a2-shipped-own-chai (assumption 2): Alternative 3 (types shipped with the mapper): scripts also `require` the `chai` of their collection, in different versions

- PASS [claim] no error in any file and the hover of `expect` contains `Chai.`

## a2-shipped-own-chai-vs-shared (assumption 2): Alternative 2, for comparison: scripts also `require` the `chai` of their collection, in different versions

- INFO [info] no error in any file and the hover of `expect` contains `Chai.`

    ```json
    {
      "openedFiles": 4,
      "checkedFiles": 4,
      "filesWithErrors": 0,
      "filesWithUntypedExpect": 0,
      "examples": []
    }
    ```


## a2-shipped-other-files (assumption 2): Alternative 3: `expect` / `test` in a `.js` file, without type packages

- PASS [claim] no error in the Bruno file
- PASS [claim] `expect`, `test` and `bru` are typed in the `.js` file while the Bruno file is open
- PASS [claim] they are gone after closing the Bruno file (the plan predicts "only while a Bruno file is open")

## a2-shipped-version-root (assumption 2): Alternative 3: other versions of the types are installed in the root of the workspace / project

- PASS [claim] no errors
- PASS [claim] `expect` has the types that the user has installed

## a2-shipped-version-subfolder (assumption 2): Alternative 3: other versions of the types are installed in a collection in a subfolder

- PASS [claim] no errors
- PASS [claim] `expect` has the types that are shipped with the mapper
