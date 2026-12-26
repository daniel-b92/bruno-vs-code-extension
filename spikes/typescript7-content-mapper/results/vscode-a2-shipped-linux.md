# Results: vscode-a2-shipped (linux)

- os: Linux 7.0.0-56-generic (linux-x64)
- node: v24.23.0
- vscode: 1.151.1
- typescript7Extension: 1.1.0
- typescript: 7.1.2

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
