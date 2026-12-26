# Results: tsc-a2 (win32)

- os: Windows_NT 10.0.26100 (win32-x64)
- node: v24.24.0
- typescript: Version 7.1.2

## a2-many-files (assumption 2): 100 Bruno files with identical declarations in one collection

- PASS [control] every Bruno file is type checked (canary)
- PASS [claim] no other errors

## a2-control-const (assumption 2): Control: `declare const` instead of `declare var` (a real duplicate)

- PASS [control] every Bruno file is type checked (canary)
- PASS [control] the duplicate declarations are reported

## a2-two-collections (assumption 2): Two collections with the same type versions in separate `node_modules`

- PASS [control] every Bruno file is type checked (canary)
- PASS [claim] no other errors

## a2-two-versions (assumption 2): Two collections with different versions of `@types/chai` / `@types/mocha`

- PASS [control] every Bruno file is type checked (canary)
- **FAIL** [claim] no other errors

    ```json
    {
      "errorCount": 29,
      "examples": [
        "a/node_modules/@types/mocha/index.d.ts(2822,14): error TS2300: Duplicate identifier 'common'.",
        "a/node_modules/@types/chai/index.d.ts(2132,23): error TS2484: Export declaration conflicts with exported declaration of 'AssertionError'.",
        "a/node_modules/@types/mocha/index.d.ts(2786,15): error TS2451: Cannot redeclare block-scoped variable 'mocha'.",
        "b/node_modules/@types/mocha/index.d.ts(2812,14): error TS2300: Duplicate identifier 'common'.",
        "b/node_modules/@types/mocha/index.d.ts(2660,13): error TS2403: Subsequent variable declarations must have the same type.  Variable 'afterEach' must be of type 'HookFunction<Hook>', but here has type 'HookFunction<void>'.",
        "b/node_modules/@types/mocha/index.d.ts(2776,15): error TS2451: Cannot redeclare block-scoped variable 'mocha'."
      ]
    }
    ```


## a2-no-types (assumption 2): Collection without `@types/chai` / `@types/mocha`

- PASS [control] every Bruno file is type checked (canary)
- **FAIL** [claim] no other errors

    ```json
    {
      "errorCount": 4,
      "examples": [
        "a/request1.bru(3,33): error TS2307: Cannot find module 'mocha' or its corresponding type declarations."
      ]
    }
    ```


## a2-mixed (assumption 2): One collection with the type packages, one without

- PASS [control] every Bruno file is type checked (canary)
- **FAIL** [claim] no other errors

    ```json
    {
      "errorCount": 2,
      "examples": [
        "b/request1.bru(2,35): error TS2307: Cannot find module 'chai' or its corresponding type declarations."
      ]
    }
    ```


## a2-mixed-untyped-first (assumption 2): One collection without the type packages (opened first), one with them

- PASS [control] every Bruno file is type checked (canary)
- **FAIL** [claim] no other errors

    ```json
    {
      "errorCount": 2,
      "examples": [
        "a/request1.bru(2,35): error TS2307: Cannot find module 'chai' or its corresponding type declarations."
      ]
    }
    ```


## a2-alt-nocheck-untyped-first (assumption 2): Alternative 1: `// @ts-nocheck` in the supplemental script, collection without types first

- PASS [control] every Bruno file is type checked (canary)
- PASS [claim] no other errors

## a2-alt-shared-no-types (assumption 2): Alternative 2 (same declarations in all files): no type packages, so `any`

- PASS [control] every Bruno file is type checked (canary)
- PASS [claim] no other errors

## a2-alt-shared-mixed (assumption 2): Alternative 2: collection without types (opened first), all use the types of the other one

- PASS [control] every Bruno file is type checked (canary)
- PASS [claim] no other errors

## a2-alt-shared-two-versions (assumption 2): Alternative 2: different versions, all use the types of the first collection

- PASS [control] every Bruno file is type checked (canary)
- PASS [claim] no other errors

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
        "a/request1.bru(3,22): error TS6053: File 'D:/a/_temp/bruno-spike-*/ws/a/node_modules/@types/mocha/index.d.ts' not found.",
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

## a2-tsc-force-var (assumption 2): `moduleDetection: force` with `declare var`

- PASS [control] every Bruno file is type checked (canary)
- **FAIL** [claim] no other errors

    ```json
    {
      "errorCount": 100,
      "examples": [
        "a/request99.bru(9,5): error TS2304: Cannot find name 'expect'."
      ]
    }
    ```


## a2-tsc-force-declare-global (assumption 2): `moduleDetection: force` with `declare global`

- PASS [control] every Bruno file is type checked (canary)
- PASS [claim] no other errors

## a2-tsc-two-versions-skip-lib-check (assumption 2): Different versions with `skipLibCheck`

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
