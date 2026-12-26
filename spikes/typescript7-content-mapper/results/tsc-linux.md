# Results: tsc (linux)

- os: Linux 7.0.0-56-generic (linux-x64)
- node: v24.23.0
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

## a4-control-no-directives (assumption 4): Control: errors in synthesized code without directives

- PASS [control] every Bruno file is type checked (canary)
- PASS [control] without directives, the errors in the synthesized code are reported

## a4-ignore-no-original (assumption 4): Directives with an invalid original range (`-1, -1`)

- PASS [control] every Bruno file is type checked (canary)
- PASS [claim] only the errors of the user code are reported

## a4-ignore-empty-original (assumption 4): Directives with an empty original range at the start of the file (`0, 0`)

- PASS [control] every Bruno file is type checked (canary)
- PASS [claim] only the errors of the user code are reported

## a4-syntax-errors-without-directives (assumption 4): Syntax errors of users without directives

- INFO [info] missing-brace.bru: errors reported by `tsc`

    ```json
    [
      "missing-brace.bru(5,2): error TS1128: Declaration or statement expected."
    ]
    ```

- INFO [info] missing-parenthesis.bru: errors reported by `tsc`

    ```json
    [
      "missing-parenthesis.bru(9,1): error TS1005: ',' expected."
    ]
    ```

- INFO [info] extra-brace.bru: errors reported by `tsc`

    ```json
    [
      "extra-brace.bru(9,1): error TS1005: ',' expected."
    ]
    ```

- INFO [info] unterminated-template.bru: errors reported by `tsc`

    ```json
    [
      "unterminated-template.bru(6,1): error TS1160: Unterminated template literal."
    ]
    ```

- INFO [info] unterminated-comment.bru: errors reported by `tsc`

    ```json
    [
      "unterminated-comment.bru(6,1): error TS1010: '*/' expected."
    ]
    ```

- INFO [info] missing-operand.bru: errors reported by `tsc`

    ```json
    [
      "missing-operand.bru(9,1): error TS1109: Expression expected."
    ]
    ```

- INFO [info] unfinished-member.bru: errors reported by `tsc`

    ```json
    [
      "unfinished-member.bru(9,1): error TS1003: Identifier expected."
    ]
    ```


## a4-syntax-errors-with-directives (assumption 4): Syntax errors of users with directives

- INFO [info] missing-brace.bru: errors reported by `tsc`

    ```json
    [
      "missing-brace.bru(5,2): error TS1128: Declaration or statement expected."
    ]
    ```

- INFO [info] missing-parenthesis.bru: errors reported by `tsc`

    ```json
    [
      "missing-parenthesis.bru(9,1): error TS1005: ',' expected."
    ]
    ```

- INFO [info] extra-brace.bru: errors reported by `tsc`

    ```json
    [
      "extra-brace.bru(9,1): error TS1005: ',' expected."
    ]
    ```

- INFO [info] unterminated-template.bru: errors reported by `tsc`

    ```json
    [
      "unterminated-template.bru(6,1): error TS1160: Unterminated template literal."
    ]
    ```

- INFO [info] unterminated-comment.bru: errors reported by `tsc`

    ```json
    [
      "unterminated-comment.bru(6,1): error TS1010: '*/' expected."
    ]
    ```

- INFO [info] missing-operand.bru: errors reported by `tsc`

    ```json
    [
      "missing-operand.bru(9,1): error TS1109: Expression expected."
    ]
    ```

- INFO [info] unfinished-member.bru: errors reported by `tsc`

    ```json
    [
      "unfinished-member.bru(9,1): error TS1003: Identifier expected."
    ]
    ```


## a4-supplemental-untyped-first (assumption 4): Directive for the supplemental script, one collection without the type packages (opened first)

- PASS [control] every Bruno file is type checked (canary)
- PASS [claim] no errors for the supplemental scripts
