# Results: lsp-a8 (linux)

- os: Linux 7.0.0-56-generic (linux-x64)
- node: v24.23.0
- typescript: 7.1.2

## a8-allow-js (assumption 8): Control: `allowJs: true`

- PASS [claim] the Bruno file is type checked
- PASS [claim] the options of the config apply to it (no error for `strict`)
- PASS [claim] the runtime objects are known in the Bruno file
- INFO [info] projects, and errors in `script.js`

    ```json
    {
      "bruProject": "tsconfig.json",
      "scriptProject": "tsconfig.json",
      "runtimeObjectsInScript": true,
      "scriptErrors": []
    }
    ```


## a8-unset (assumption 8): `allowJs` is not set

- PASS [claim] the Bruno file is type checked
- PASS [claim] the options of the config apply to it (no error for `strict`)
- PASS [claim] the runtime objects are known in the Bruno file
- INFO [info] projects, and errors in `script.js`

    ```json
    {
      "bruProject": "tsconfig.json",
      "scriptProject": "(inferred)",
      "runtimeObjectsInScript": false,
      "scriptErrors": [
        {
          "line": 2,
          "code": 2304,
          "message": "Cannot find name 'bru'."
        },
        {
          "line": 2,
          "code": 2304,
          "message": "Cannot find name 'req'."
        },
        {
          "line": 2,
          "code": 2304,
          "message": "Cannot find name 'res'."
        },
        {
          "line": 3,
          "code": 2304,
          "message": "Cannot find name 'expect'."
        },
        {
          "line": 4,
          "code": 2593,
          "message": "Cannot find name 'test'. Do you need to install type definitions for a test runner? Try `npm i --save-dev @types/jest` or `npm i --save-dev @types/mocha` and then add 'jest' or 'mocha' to the types field in your tsconfig."
        }
      ]
    }
    ```


## a8-false (assumption 8): `allowJs: false`

- PASS [claim] the Bruno file is type checked
- PASS [claim] the options of the config apply to it (no error for `strict`)
- PASS [claim] the runtime objects are known in the Bruno file
- INFO [info] projects, and errors in `script.js`

    ```json
    {
      "bruProject": "tsconfig.json",
      "scriptProject": "(inferred)",
      "runtimeObjectsInScript": false,
      "scriptErrors": [
        {
          "line": 2,
          "code": 2304,
          "message": "Cannot find name 'bru'."
        },
        {
          "line": 2,
          "code": 2304,
          "message": "Cannot find name 'req'."
        },
        {
          "line": 2,
          "code": 2304,
          "message": "Cannot find name 'res'."
        },
        {
          "line": 3,
          "code": 2304,
          "message": "Cannot find name 'expect'."
        },
        {
          "line": 4,
          "code": 2593,
          "message": "Cannot find name 'test'. Do you need to install type definitions for a test runner? Try `npm i --save-dev @types/jest` or `npm i --save-dev @types/mocha` and then add 'jest' or 'mocha' to the types field in your tsconfig."
        }
      ]
    }
    ```


## a8-no-include (assumption 8): `allowJs` is not set, no `include`

- PASS [claim] the Bruno file is type checked
- PASS [claim] the options of the config apply to it (no error for `strict`)
- PASS [claim] the runtime objects are known in the Bruno file
- INFO [info] projects, and errors in `script.js`

    ```json
    {
      "bruProject": "tsconfig.json",
      "scriptProject": "(inferred)",
      "runtimeObjectsInScript": false,
      "scriptErrors": [
        {
          "line": 2,
          "code": 2304,
          "message": "Cannot find name 'bru'."
        },
        {
          "line": 2,
          "code": 2304,
          "message": "Cannot find name 'req'."
        },
        {
          "line": 2,
          "code": 2304,
          "message": "Cannot find name 'res'."
        },
        {
          "line": 3,
          "code": 2304,
          "message": "Cannot find name 'expect'."
        },
        {
          "line": 4,
          "code": 2593,
          "message": "Cannot find name 'test'. Do you need to install type definitions for a test runner? Try `npm i --save-dev @types/jest` or `npm i --save-dev @types/mocha` and then add 'jest' or 'mocha' to the types field in your tsconfig."
        }
      ]
    }
    ```


## a8-files (assumption 8): `allowJs` is not set, the Bruno file is listed in `files`

- PASS [claim] the Bruno file is type checked
- PASS [claim] the options of the config apply to it (no error for `strict`)
- PASS [claim] the runtime objects are known in the Bruno file
- INFO [info] projects, and errors in `script.js`

    ```json
    {
      "bruProject": "tsconfig.json",
      "scriptProject": "(inferred)",
      "runtimeObjectsInScript": false,
      "scriptErrors": [
        {
          "line": 2,
          "code": 2304,
          "message": "Cannot find name 'bru'."
        },
        {
          "line": 2,
          "code": 2304,
          "message": "Cannot find name 'req'."
        },
        {
          "line": 2,
          "code": 2304,
          "message": "Cannot find name 'res'."
        },
        {
          "line": 3,
          "code": 2304,
          "message": "Cannot find name 'expect'."
        },
        {
          "line": 4,
          "code": 2593,
          "message": "Cannot find name 'test'. Do you need to install type definitions for a test runner? Try `npm i --save-dev @types/jest` or `npm i --save-dev @types/mocha` and then add 'jest' or 'mocha' to the types field in your tsconfig."
        }
      ]
    }
    ```


## a8-check-js (assumption 8): `checkJs: true`, `allowJs` is not set

- PASS [claim] the Bruno file is type checked
- PASS [claim] the options of the config apply to it (no error for `strict`)
- PASS [claim] the runtime objects are known in the Bruno file
- INFO [info] projects, and errors in `script.js`

    ```json
    {
      "bruProject": "tsconfig.json",
      "scriptProject": "tsconfig.json",
      "runtimeObjectsInScript": true,
      "scriptErrors": []
    }
    ```


## a8-jsconfig (assumption 8): `jsconfig.json` without `allowJs`

- PASS [claim] the Bruno file is type checked
- PASS [claim] the options of the config apply to it (no error for `strict`)
- PASS [claim] the runtime objects are known in the Bruno file
- INFO [info] projects, and errors in `script.js`

    ```json
    {
      "bruProject": "jsconfig.json",
      "scriptProject": "jsconfig.json",
      "runtimeObjectsInScript": true,
      "scriptErrors": []
    }
    ```


## a8-not-opted-in (assumption 8): Config without `contentMappers`, `allowJs` is not set

- PASS [claim] the Bruno file is type checked
- PASS [claim] it is checked with the default options, as the plan expects (error for `strict`)
- PASS [claim] the runtime objects are known in the Bruno file
- INFO [info] projects, and errors in `script.js`

    ```json
    {
      "bruProject": "(inferred)",
      "scriptProject": "(inferred)",
      "runtimeObjectsInScript": true,
      "scriptErrors": []
    }
    ```


## a8-not-opted-in-allow-js (assumption 8): Config without `contentMappers`, `allowJs: true`

- PASS [claim] the Bruno file is type checked
- PASS [claim] it is checked with the default options, as the plan expects (error for `strict`)
- PASS [claim] the runtime objects are known in the Bruno file
- INFO [info] projects, and errors in `script.js`

    ```json
    {
      "bruProject": "(inferred)",
      "scriptProject": "tsconfig.json",
      "runtimeObjectsInScript": false,
      "scriptErrors": [
        {
          "line": 2,
          "code": 2304,
          "message": "Cannot find name 'bru'."
        },
        {
          "line": 2,
          "code": 2304,
          "message": "Cannot find name 'req'."
        },
        {
          "line": 2,
          "code": 2304,
          "message": "Cannot find name 'res'."
        },
        {
          "line": 3,
          "code": 2304,
          "message": "Cannot find name 'expect'."
        },
        {
          "line": 4,
          "code": 2593,
          "message": "Cannot find name 'test'. Do you need to install type definitions for a test runner? Try `npm i --save-dev @types/jest` or `npm i --save-dev @types/mocha` and then add 'jest' or 'mocha' to the types field in your tsconfig."
        }
      ]
    }
    ```


## a8-without-ts-check (assumption 8): Control: virtual code without `// @ts-check`, `allowJs` is not set

- PASS [control] without `// @ts-check`, the Bruno file is not type checked
