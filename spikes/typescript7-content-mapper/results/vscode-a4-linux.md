# Results: vscode-a4 (linux)

- os: Linux 7.0.0-56-generic (linux-x64)
- node: v24.23.0
- vscode: 1.151.1
- typescript7Extension: 1.1.0
- typescript: 7.1.2

## a4-control-no-directives (assumption 4): Control: errors in synthesized code without directives

- PASS [control] without directives, the errors in the synthesized code are reported
- PASS [claim] the errors of the user code are reported, also in the first character behind synthesized code

## a4-ignore-no-original (assumption 4): Directives with an invalid original range (`-1, -1`)

- PASS [claim] no error for the synthesized code
- PASS [claim] the errors of the user code are reported, also in the first character behind synthesized code

## a4-ignore-empty-original (assumption 4): Directives with an empty original range at the start of the file (`0, 0`)

- PASS [claim] no error for the synthesized code
- PASS [claim] the errors of the user code are reported, also in the first character behind synthesized code

## a4-syntax-errors-without-directives (assumption 4): Syntax errors of users without directives

- INFO [info] missing-brace (`if (true) {`): an error is reported

    ```json
    [
      {
        "line": 0,
        "code": 18080,
        "message": "Virtual code produced by the content mapper 'spike.bruno-mapper-spike[0] (@spike/bruno-content-mapper@0.0.1)' has problems with no corresponding location in this file."
      }
    ]
    ```

- INFO [info] missing-parenthesis (`test("a", () => {}`): an error is reported

    ```json
    [
      {
        "line": 8,
        "code": 1005,
        "message": "',' expected."
      }
    ]
    ```

- INFO [info] extra-brace (`}`): an error is reported

    ```json
    [
      {
        "line": 8,
        "code": 1005,
        "message": "',' expected."
      }
    ]
    ```

- INFO [info] unterminated-template (`const a = 'abc`): an error is reported

    ```json
    [
      {
        "line": 0,
        "code": 18080,
        "message": "Virtual code produced by the content mapper 'spike.bruno-mapper-spike[0] (@spike/bruno-content-mapper@0.0.1)' has problems with no corresponding location in this file."
      }
    ]
    ```

- INFO [info] unterminated-comment (`/* abc`): an error is reported

    ```json
    [
      {
        "line": 0,
        "code": 18080,
        "message": "Virtual code produced by the content mapper 'spike.bruno-mapper-spike[0] (@spike/bruno-content-mapper@0.0.1)' has problems with no corresponding location in this file."
      }
    ]
    ```

- INFO [info] missing-operand (`const a = 1 +`): an error is reported

    ```json
    [
      {
        "line": 8,
        "code": 1109,
        "message": "Expression expected."
      }
    ]
    ```

- INFO [info] unfinished-member (`bru.`): an error is reported

    ```json
    [
      {
        "line": 8,
        "code": 1003,
        "message": "Identifier expected."
      }
    ]
    ```


## a4-syntax-errors-with-directives (assumption 4): Syntax errors of users with directives

- PASS [claim] missing-brace (`if (true) {`): an error is reported
- PASS [claim] missing-parenthesis (`test("a", () => {}`): an error is reported
- PASS [claim] extra-brace (`}`): an error is reported
- PASS [claim] unterminated-template (`const a = 'abc`): an error is reported
- PASS [claim] unterminated-comment (`/* abc`): an error is reported
- PASS [claim] missing-operand (`const a = 1 +`): an error is reported
- PASS [claim] unfinished-member (`bru.`): an error is reported

## a4-supplemental-untyped-first (assumption 4): Directive for the supplemental script, one collection without the type packages (opened first)

- INFO [info] no error in any file and the hover of `expect` contains `Chai.`

    ```json
    {
      "openedFiles": 4,
      "checkedFiles": 4,
      "filesWithErrors": 0,
      "filesWithUntypedExpect": 4,
      "examples": [
        {
          "file": "a/request0.bru",
          "errors": [],
          "expectHover": "```typescript\nvar expect: () => any\n```\n"
        },
        {
          "file": "b/request0.bru",
          "errors": [],
          "expectHover": "```typescript\nvar expect: () => any\n```\n"
        }
      ]
    }
    ```

