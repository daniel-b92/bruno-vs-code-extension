# Results: tsc-a9-shipped (linux)

- os: Linux 7.0.0-56-generic (linux-x64)
- node: v24.23.0
- typescript: Version 7.1.2

## a9-shipped-types (assumption 9): Same alternative with the types shipped with the mapper, no type packages installed

- INFO [info] errors of `tsc -p shared/tsconfig.json`

    ```json
    []
    ```


## a9-shipped-types-with-bru (assumption 9): Same, in a project that also contains Bruno files, the collection has another version of the types

- INFO [info] errors of `tsc -p shared/tsconfig.json`

    ```json
    []
    ```

