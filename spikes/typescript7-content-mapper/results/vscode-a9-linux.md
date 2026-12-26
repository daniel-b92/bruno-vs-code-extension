# Results: vscode-a9 (linux)

- os: Linux 7.0.0-56-generic (linux-x64)
- node: v24.23.0
- vscode: 1.151.1
- typescript7Extension: 1.1.0
- typescript: 7.1.2

## a9-control-script-in-collection (assumption 9): Control: a script within a collection that lists the mapper, no Bruno file opened

- PASS [control] `bru` / `req` / `res` are known in the script, without an open Bruno file
- INFO [info] type of `expect`, without an open Bruno file

    ```json
    {
      "expectHover": "```typescript\nvar expect: (val: any, message?: string) => Chai.Assertion\n```\n"
    }
    ```


## a9-own-config (assumption 9): The folder has its own config, the collection lists the mapper and includes the folder

- **FAIL** [claim] `bru` / `req` / `res` are known in the script, before a Bruno file was opened

    ```json
    {
      "project": "(not available in VS Code)",
      "errors": [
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
      ],
      "hover": "```typescript\nany\n```\n"
    }
    ```

- INFO [info] type of `expect`, before a Bruno file was opened

    ```json
    {
      "expectHover": "```typescript\nany\n```\n"
    }
    ```

- **FAIL** [claim] `bru` / `req` / `res` are known in the script, while a Bruno file is open

    ```json
    {
      "project": "(not available in VS Code)",
      "errors": [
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
      ],
      "hover": "```typescript\nany\n```\n"
    }
    ```

- INFO [info] type of `expect`, while a Bruno file is open

    ```json
    {
      "expectHover": "```typescript\nany\n```\n"
    }
    ```


## a9-own-config-tier1 (assumption 9): The folder has its own config, the collection has none

- **FAIL** [claim] `bru` / `req` / `res` are known in the script, before a Bruno file was opened

    ```json
    {
      "project": "(not available in VS Code)",
      "errors": [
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
      ],
      "hover": "```typescript\nany\n```\n"
    }
    ```

- INFO [info] type of `expect`, before a Bruno file was opened

    ```json
    {
      "expectHover": "```typescript\nany\n```\n"
    }
    ```

- **FAIL** [claim] `bru` / `req` / `res` are known in the script, while a Bruno file is open

    ```json
    {
      "project": "(not available in VS Code)",
      "errors": [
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
      ],
      "hover": "```typescript\nany\n```\n"
    }
    ```

- INFO [info] type of `expect`, while a Bruno file is open

    ```json
    {
      "expectHover": "```typescript\nany\n```\n"
    }
    ```


## a9-no-config-tier1 (assumption 9): No config at all

- **FAIL** [claim] `bru` / `req` / `res` are known in the script, before a Bruno file was opened

    ```json
    {
      "project": "(not available in VS Code)",
      "errors": [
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
      ],
      "hover": "```typescript\nany\n```\n"
    }
    ```

- INFO [info] type of `expect`, before a Bruno file was opened

    ```json
    {
      "expectHover": "```typescript\nany\n```\n"
    }
    ```

- PASS [claim] `bru` / `req` / `res` are known in the script, while a Bruno file is open
- INFO [info] type of `expect`, while a Bruno file is open

    ```json
    {
      "expectHover": "```typescript\nvar expect: (val: any, message?: string) => Chai.Assertion\n```\n"
    }
    ```


## a9-no-config (assumption 9): No config for the folder, the collection includes it. Script opened first

- **FAIL** [claim] `bru` / `req` / `res` are known in the script, before a Bruno file was opened

    ```json
    {
      "project": "(not available in VS Code)",
      "errors": [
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
      ],
      "hover": "```typescript\nany\n```\n"
    }
    ```

- INFO [info] type of `expect`, before a Bruno file was opened

    ```json
    {
      "expectHover": "```typescript\nany\n```\n"
    }
    ```

- PASS [claim] `bru` / `req` / `res` are known in the script, while a Bruno file is open
- INFO [info] type of `expect`, while a Bruno file is open

    ```json
    {
      "expectHover": "```typescript\nvar expect: (val: any, message?: string) => Chai.Assertion\n```\n"
    }
    ```


## a9-no-config-bru-first (assumption 9): No config for the folder, the collection includes it. Bruno file opened first

- PASS [claim] `bru` / `req` / `res` are known in the script, while a Bruno file is open
- INFO [info] type of `expect`, while a Bruno file is open

    ```json
    {
      "expectHover": "```typescript\nvar expect: (val: any, message?: string) => Chai.Assertion\n```\n"
    }
    ```


## a9-alternative-types (assumption 9): Alternative: the config of the folder lists the definitions of the package in `types`

- PASS [claim] `bru` / `req` / `res` are known in the script, without an open Bruno file
- INFO [info] type of `expect`, without an open Bruno file

    ```json
    {
      "expectHover": "```typescript\nvar expect: (val: any, message?: string) => Chai.Assertion\n```\n"
    }
    ```


## a9-alternative-types-in-collection (assumption 9): Same alternative, but the type packages are only installed in the collection

- PASS [claim] `bru` / `req` / `res` are known in the script, without an open Bruno file
- INFO [info] type of `expect`, without an open Bruno file

    ```json
    {
      "expectHover": "```typescript\nvar expect: () => any\n```\n"
    }
    ```


## a9-alternative-include-bru (assumption 9): Alternative: the config of the folder lists the mapper and includes the collection

- PASS [claim] `bru` / `req` / `res` are known in the script, without an open Bruno file
- INFO [info] type of `expect`, without an open Bruno file

    ```json
    {
      "expectHover": "```typescript\nvar expect: (val: any, message?: string) => Chai.Assertion\n```\n"
    }
    ```

