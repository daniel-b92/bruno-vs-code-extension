# Results: tsc-a2-shipped (linux)

- os: Linux 7.0.0-56-generic (linux-x64)
- node: v24.23.0
- typescript: Version 7.1.2

## a2-shipped-many-files (assumption 2): Alternative 3 (types shipped with the mapper): 100 Bruno files

- PASS [control] every Bruno file is type checked (canary)
- PASS [claim] no other errors

## a2-shipped-no-types (assumption 2): Alternative 3 (types shipped with the mapper): collection without type packages

- PASS [control] every Bruno file is type checked (canary)
- PASS [claim] no other errors

## a2-shipped-mixed-untyped-first (assumption 2): Alternative 3 (types shipped with the mapper): collection without types (opened first), one with them

- PASS [control] every Bruno file is type checked (canary)
- PASS [claim] no other errors

## a2-shipped-two-versions (assumption 2): Alternative 3 (types shipped with the mapper): two collections with different versions

- PASS [control] every Bruno file is type checked (canary)
- PASS [claim] no other errors

## a2-shipped-only-chai (assumption 2): Alternative 3 (types shipped with the mapper): only `@types/chai` is installed

- PASS [control] every Bruno file is type checked (canary)
- PASS [claim] no other errors

## a2-shipped-only-chai-vs-shared (assumption 2): Alternative 2, for comparison: only `@types/chai` is installed

- PASS [control] every Bruno file is type checked (canary)
- **FAIL** [claim] no other errors

    ```json
    {
      "errorCount": 4,
      "examples": [
        "a/request1.bru(3,22): error TS6053: File '/tmp/claude-1000/bruno-spike-*/ws/a/node_modules/@types/mocha/index.d.ts' not found.",
        "a/request1.bru(7,15): error TS2503: Cannot find namespace 'Mocha'."
      ]
    }
    ```


## a2-shipped-own-chai (assumption 2): Alternative 3 (types shipped with the mapper): scripts also `require` the `chai` of their collection, in different versions

- PASS [control] every Bruno file is type checked (canary)
- **FAIL** [claim] no other errors

    ```json
    {
      "errorCount": 13,
      "examples": [
        "a/node_modules/@types/chai/index.d.ts(149,21): error TS2300: Duplicate identifier 'OperatorComparable'.",
        "a/node_modules/@types/chai/index.d.ts(2132,23): error TS2484: Export declaration conflicts with exported declaration of 'AssertionError'.",
        "b/node_modules/@types/chai/index.d.ts(147,17): error TS2300: Duplicate identifier 'OperatorComparable'."
      ]
    }
    ```


## a2-shipped-own-chai-vs-shared (assumption 2): Alternative 2, for comparison: scripts also `require` the `chai` of their collection, in different versions

- PASS [control] every Bruno file is type checked (canary)
- **FAIL** [claim] no other errors

    ```json
    {
      "errorCount": 13,
      "examples": [
        "a/node_modules/@types/chai/index.d.ts(149,21): error TS2300: Duplicate identifier 'OperatorComparable'.",
        "a/node_modules/@types/chai/index.d.ts(2132,23): error TS2484: Export declaration conflicts with exported declaration of 'AssertionError'.",
        "b/node_modules/@types/chai/index.d.ts(147,17): error TS2300: Duplicate identifier 'OperatorComparable'."
      ]
    }
    ```


## a2-shipped-version-root (assumption 2): Alternative 3: other versions of the types are installed in the root of the workspace / project

- PASS [control] every Bruno file is type checked (canary)
- PASS [claim] no other errors

## a2-shipped-version-subfolder (assumption 2): Alternative 3: other versions of the types are installed in a collection in a subfolder

- PASS [control] every Bruno file is type checked (canary)
- PASS [claim] no other errors

## a2-shipped-tsc-force (assumption 2): Alternative 3 (types shipped with the mapper): `moduleDetection: force`

- PASS [control] every Bruno file is type checked (canary)
- PASS [claim] no other errors

## a2-shipped-tsc-own-chai-skip-lib-check (assumption 2): Alternative 3 (types shipped with the mapper): own `chai` in different versions, with `skipLibCheck`

- PASS [control] every Bruno file is type checked (canary)
- PASS [claim] no other errors

## a2-shipped-tsc-types-mocha (assumption 2): Alternative 3 (types shipped with the mapper): `"types": ["mocha"]` with another version of `@types/mocha`

- PASS [control] every Bruno file is type checked (canary)
- PASS [claim] no other errors
