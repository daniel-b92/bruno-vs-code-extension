# Results: vscode-a1 (win32)

- os: Windows_NT 10.0.26100 (win32-x64)
- node: v24.24.0
- vscode: 1.151.1
- typescript7Extension: 1.1.0
- typescript: 7.1.2

## a1-native-path (assumption 1): Native absolute path (with space, apostrophe, parentheses, `&` and `ü`)

- PASS [claim] only the deliberate wrong type is reported, so `bru` / `req` are known and typed
- PASS [claim] hover shows the type from `bruno-runtime.d.ts`
- PASS [claim] definition leads to `bruno-runtime.d.ts`

## a1-forward-slashes (assumption 1): Absolute path with forward slashes (differs from the native form on Windows only)

- PASS [claim] only the deliberate wrong type is reported, so `bru` / `req` are known and typed
- PASS [claim] hover shows the type from `bruno-runtime.d.ts`
- PASS [claim] definition leads to `bruno-runtime.d.ts`

## a1-backslashes (assumption 1): Absolute path with backslashes (the native form on Windows)

- PASS [claim] only the deliberate wrong type is reported, so `bru` / `req` are known and typed
- PASS [claim] hover shows the type from `bruno-runtime.d.ts`
- PASS [claim] definition leads to `bruno-runtime.d.ts`

## a1-wrong-path (assumption 1): Control: path of a file that does not exist

- PASS [control] with a wrong path, the runtime objects are unknown
- INFO [info] what the user would see for a wrong path

    ```json
    [
      {
        "line": 7,
        "code": 2304,
        "message": "Cannot find name 'bru'."
      },
      {
        "line": 8,
        "code": 2304,
        "message": "Cannot find name 'req'."
      },
      {
        "line": 9,
        "code": 2304,
        "message": "Cannot find name 'bru'."
      },
      {
        "line": 0,
        "code": 18080,
        "message": "Virtual code produced by the content mapper 'spike.bruno-mapper-spike[0] (@spike/bruno-content-mapper@0.0.1)' has problems with no corresponding location in this file."
      },
      {
        "line": 0,
        "code": 18080,
        "message": "Virtual code produced by the content mapper 'spike.bruno-mapper-spike[0] (@spike/bruno-content-mapper@0.0.1)' has problems with no corresponding location in this file."
      }
    ]
    ```

