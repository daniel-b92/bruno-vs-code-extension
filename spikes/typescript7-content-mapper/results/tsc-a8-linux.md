# Results: tsc-a8 (linux)

- os: Linux 7.0.0-56-generic (linux-x64)
- node: v24.23.0
- typescript: Version 7.1.2

## a8-allow-js (assumption 8): Control: `allowJs: true`

- PASS [claim] `tsc -p` type checks the Bruno file (canary)
- INFO [info] files of the program and errors of `tsc -p`

    ```json
    {
      "files": [
        "main.bru.0.ts",
        "main.bru",
        "script.js"
      ],
      "errors": [
        "main.bru(6,31): error TS2322: Type 'string' is not assignable to type 'number'.",
        "script.js(2,29): error TS2322: Type 'string' is not assignable to type 'number'."
      ]
    }
    ```


## a8-unset (assumption 8): `allowJs` is not set

- PASS [claim] `tsc -p` type checks the Bruno file (canary)
- INFO [info] files of the program and errors of `tsc -p`

    ```json
    {
      "files": [
        "main.bru.0.ts",
        "main.bru"
      ],
      "errors": [
        "main.bru(6,31): error TS2322: Type 'string' is not assignable to type 'number'."
      ]
    }
    ```


## a8-false (assumption 8): `allowJs: false`

- PASS [claim] `tsc -p` type checks the Bruno file (canary)
- INFO [info] files of the program and errors of `tsc -p`

    ```json
    {
      "files": [
        "main.bru.0.ts",
        "main.bru"
      ],
      "errors": [
        "main.bru(6,31): error TS2322: Type 'string' is not assignable to type 'number'."
      ]
    }
    ```


## a8-no-include (assumption 8): `allowJs` is not set, no `include`

- PASS [claim] `tsc -p` type checks the Bruno file (canary)
- INFO [info] files of the program and errors of `tsc -p`

    ```json
    {
      "files": [
        "main.bru.0.ts",
        "main.bru"
      ],
      "errors": [
        "main.bru(6,31): error TS2322: Type 'string' is not assignable to type 'number'."
      ]
    }
    ```


## a8-files (assumption 8): `allowJs` is not set, the Bruno file is listed in `files`

- PASS [claim] `tsc -p` type checks the Bruno file (canary)
- INFO [info] files of the program and errors of `tsc -p`

    ```json
    {
      "files": [
        "main.bru.0.ts",
        "main.bru"
      ],
      "errors": [
        "main.bru(6,31): error TS2322: Type 'string' is not assignable to type 'number'."
      ]
    }
    ```


## a8-check-js (assumption 8): `checkJs: true`, `allowJs` is not set

- PASS [claim] `tsc -p` type checks the Bruno file (canary)
- INFO [info] files of the program and errors of `tsc -p`

    ```json
    {
      "files": [
        "main.bru.0.ts",
        "main.bru",
        "script.js"
      ],
      "errors": [
        "main.bru(6,31): error TS2322: Type 'string' is not assignable to type 'number'.",
        "script.js(2,29): error TS2322: Type 'string' is not assignable to type 'number'."
      ]
    }
    ```


## a8-jsconfig (assumption 8): `jsconfig.json` without `allowJs`

- PASS [claim] `tsc -p` type checks the Bruno file (canary)
- INFO [info] files of the program and errors of `tsc -p`

    ```json
    {
      "files": [
        "main.bru.0.ts",
        "main.bru",
        "script.js"
      ],
      "errors": [
        "main.bru(6,31): error TS2322: Type 'string' is not assignable to type 'number'.",
        "script.js(2,29): error TS2322: Type 'string' is not assignable to type 'number'."
      ]
    }
    ```


## a8-not-opted-in (assumption 8): Config without `contentMappers`, `allowJs` is not set

- INFO [info] files of the program and errors of `tsc -p`

    ```json
    {
      "files": [],
      "errors": [
        "error TS18003: No inputs were found in config file '/tmp/claude-1000/bruno-spike-*/ws/tsconfig.json'. Specified 'include' paths were '[\"**/*\"]' and 'exclude' paths were '[\"node_modules\"]'."
      ]
    }
    ```


## a8-not-opted-in-allow-js (assumption 8): Config without `contentMappers`, `allowJs: true`

- INFO [info] files of the program and errors of `tsc -p`

    ```json
    {
      "files": [
        "script.js"
      ],
      "errors": [
        "script.js(2,29): error TS2322: Type 'string' is not assignable to type 'number'.",
        "script.js(3,1): error TS2304: Cannot find name 'bru'.",
        "script.js(3,17): error TS2304: Cannot find name 'req'.",
        "script.js(3,32): error TS2304: Cannot find name 'res'.",
        "script.js(4,1): error TS2304: Cannot find name 'expect'.",
        "script.js(5,1): error TS2593: Cannot find name 'test'. Do you need to install type definitions for a test runner? Try `npm i --save-dev @types/jest` or `npm i --save-dev @types/mocha` and then add 'jest' or 'mocha' to the types field in your tsconfig."
      ]
    }
    ```

