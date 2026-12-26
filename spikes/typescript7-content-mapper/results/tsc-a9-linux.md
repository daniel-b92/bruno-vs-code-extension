# Results: tsc-a9 (linux)

- os: Linux 7.0.0-56-generic (linux-x64)
- node: v24.23.0
- typescript: Version 7.1.2

## a9-own-config (assumption 9): The folder has its own config, the collection lists the mapper and includes the folder

- INFO [info] errors of `tsc -p shared/tsconfig.json`

    ```json
    [
      "shared/script.js(3,1): error TS2304: Cannot find name 'bru'.",
      "shared/script.js(3,17): error TS2304: Cannot find name 'req'.",
      "shared/script.js(3,32): error TS2304: Cannot find name 'res'.",
      "shared/script.js(4,1): error TS2304: Cannot find name 'expect'.",
      "shared/script.js(5,1): error TS2593: Cannot find name 'test'. Do you need to install type definitions for a test runner? Try `npm i --save-dev @types/jest` or `npm i --save-dev @types/mocha` and then add 'jest' or 'mocha' to the types field in your tsconfig."
    ]
    ```

- INFO [info] errors of `tsc -p collection/tsconfig.json`

    ```json
    []
    ```


## a9-no-config (assumption 9): No config for the folder, the collection includes it. Script opened first

- INFO [info] errors of `tsc -p collection/tsconfig.json`

    ```json
    []
    ```


## a9-alternative-types (assumption 9): Alternative: the config of the folder lists the definitions of the package in `types`

- INFO [info] errors of `tsc -p shared/tsconfig.json`

    ```json
    []
    ```


## a9-alternative-types-in-collection (assumption 9): Same alternative, but the type packages are only installed in the collection

- INFO [info] errors of `tsc -p shared/tsconfig.json`

    ```json
    [
      "node_modules/@spike/bruno-content-mapper/globals.d.ts(4,35): error TS2307: Cannot find module 'chai' or its corresponding type declarations.",
      "node_modules/@spike/bruno-content-mapper/globals.d.ts(5,33): error TS2307: Cannot find module 'mocha' or its corresponding type declarations."
    ]
    ```


## a9-alternative-include-bru (assumption 9): Alternative: the config of the folder lists the mapper and includes the collection

- INFO [info] errors of `tsc -p shared/tsconfig.json`

    ```json
    []
    ```

