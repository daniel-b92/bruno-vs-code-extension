# Results: vscode-a3 (win32)

- os: Windows_NT 10.0.26100 (win32-x64)
- node: v24.24.0
- vscode: 1.151.1
- typescript7Extension: 1.1.0
- typescript: 7.1.2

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
    "Could not find a declaration file for module 'untyped-package'. 'd:/a/_temp/bruno-spike-*/ws/node_modules/untyped-package/index.js' implicitly has an 'any' type.\n  Try `npm i --save-dev @types/untyped-package` if it exists or add a new declaration (.d.ts) file containing `declare module 'untyped-package';`"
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
    "Could not find a declaration file for module 'untyped-package'. 'd:/a/_temp/bruno-spike-*/ws/node_modules/untyped-package/index.js' implicitly has an 'any' type.\n  Try `npm i --save-dev @types/untyped-package` if it exists or add a new declaration (.d.ts) file containing `declare module 'untyped-package';`"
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

