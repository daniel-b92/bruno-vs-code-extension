# Results: lsp-a9-shipped (linux)

- os: Linux 7.0.0-56-generic (linux-x64)
- node: v24.23.0
- typescript: 7.1.2

## a9-shipped-types (assumption 9): Same alternative with the types shipped with the mapper, no type packages installed

- PASS [claim] `bru` / `req` / `res` are known in the script, without an open Bruno file
- INFO [info] type of `expect`, without an open Bruno file

    ```json
    {
      "expectHover": "var expect: (val: any, message?: string) => Chai.Assertion"
    }
    ```


## a9-shipped-types-with-bru (assumption 9): Same, in a project that also contains Bruno files, the collection has another version of the types

- PASS [claim] `bru` / `req` / `res` are known in the script, before a Bruno file was opened
- INFO [info] type of `expect`, before a Bruno file was opened

    ```json
    {
      "expectHover": "var expect: (val: any, message?: string) => Chai.Assertion"
    }
    ```

- PASS [claim] `bru` / `req` / `res` are known in the script, while a Bruno file is open
- INFO [info] type of `expect`, while a Bruno file is open

    ```json
    {
      "expectHover": "var expect: (val: any, message?: string) => Chai.Assertion"
    }
    ```

