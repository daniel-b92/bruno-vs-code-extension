# Results: vscode-a7 (linux)

- os: Linux 7.0.0-56-generic (linux-x64)
- node: v24.23.0
- vscode: 1.151.1
- typescript7Extension: 1.1.0
- typescript: 7.1.2

## a7-single-block (assumption 7): Members of an interface within a block

- PASS [control] the class does not implement the interface before the fix
- PASS [claim] "Implement interface" is offered and inserts several lines
- PASS [claim] after applying it, the class implements the interface
- PASS [claim] the only errors afterwards are the ones that the same fix also causes in a plain `.js` file
- INFO [info] the content after applying the fix

    ```json
    {
      "lines": [
        "meta {",
        "  name: spike",
        "}",
        "",
        "tests {",
        "  /** @type {number} */ const canary = \"canary\";",
        "  /** @typedef {{ a: string, b(x: number): void }} I */",
        "  /** @implements {I} */",
        "  class B {",
        "      a: string;",
        "      b(x: number) {",
        "          throw new Error(\"Method not implemented.\");",
        "      }",
        "  }",
        "}",
        ""
      ]
    }
    ```

- PASS [claim] all edits are within the block
- PASS [claim] the inserted members are indented deeper than the class

## a7-split-spans (assumption 7): Class around a relative `require`, i.e. the block consists of several spans

- PASS [control] the class does not implement the interface before the fix
- PASS [claim] "Implement interface" is offered and inserts several lines
- PASS [claim] after applying it, the class implements the interface
- PASS [claim] the only errors afterwards are the ones that the same fix also causes in a plain `.js` file
- INFO [info] the content after applying the fix

    ```json
    {
      "lines": [
        "meta {",
        "  name: spike",
        "}",
        "",
        "tests {",
        "  /** @type {number} */ const canary = \"canary\";",
        "  /** @typedef {{ a: string, b(x: number): void }} I */",
        "  /** @implements {I} */",
        "  class B {",
        "    a: string;",
        "    b(x: number) {",
        "        throw new Error(\"Method not implemented.\");",
        "    }",
        "    c() {",
        "      return require(\"./lib/helper\");",
        "    }",
        "  }",
        "}",
        ""
      ]
    }
    ```


## a7-crlf (assumption 7): A file with CRLF line breaks

- PASS [control] the class does not implement the interface before the fix
- PASS [claim] "Implement interface" is offered and inserts several lines
- PASS [claim] after applying it, the class implements the interface
- PASS [claim] the only errors afterwards are the ones that the same fix also causes in a plain `.js` file
- INFO [info] the content after applying the fix

    ```json
    {
      "lines": [
        "meta {\r",
        "  name: spike\r",
        "}\r",
        "\r",
        "tests {\r",
        "  /** @type {number} */ const canary = \"canary\";\r",
        "  /** @typedef {{ a: string, b(x: number): void }} I */\r",
        "  /** @implements {I} */\r",
        "  class B {\r",
        "      a: string;\r",
        "      b(x: number) {\r",
        "          throw new Error(\"Method not implemented.\");\r",
        "      }\r",
        "  }\r",
        "}\r",
        ""
      ]
    }
    ```

- INFO [info] line breaks of the edits and the result

    ```json
    {
      "editsWithCrlf": 0,
      "editsWithLfOnly": 2,
      "resultHasLfOnly": false
    }
    ```


## a7-yaml (assumption 7): A script in a file of a Yaml collection

- PASS [control] the class does not implement the interface before the fix
- PASS [claim] "Implement interface" is offered and inserts several lines
- PASS [claim] after applying it, the class implements the interface
- PASS [claim] the only errors afterwards are the ones that the same fix also causes in a plain `.js` file
- INFO [info] the content after applying the fix

    ```json
    {
      "lines": [
        "info:",
        "  name: spike",
        "runtime:",
        "  scripts:",
        "    - type: tests",
        "      code: |-",
        "        // @ts-check",
        "        /** @type {number} */ const canary = \"canary\";",
        "        /** @typedef {{ a: string, b(x: number): void }} I */",
        "        /** @implements {I} */",
        "        class B {",
        "            a: string;",
        "            b(x: number) {",
        "                throw new Error(\"Method not implemented.\");",
        "            }",
        "        }",
        ""
      ]
    }
    ```

- PASS [claim] all lines of the script are still indented like the Yaml block, so the Yaml stays intact

## a7-two-blocks (assumption 7): "Implement all unimplemented interfaces" with classes in two blocks

- PASS [claim] the fix changes both blocks and both classes implement their interface afterwards

## a7-needs-import (assumption 7): The fix also needs an import, the class is in the second block

- PASS [control] the class does not implement the interface before the fix
- PASS [claim] "Implement interface" is offered and inserts several lines
- PASS [claim] after applying it, the class implements the interface
- **FAIL** [claim] the only errors afterwards are the ones that the same fix also causes in a plain `.js` file

    ```json
    [
      {
        "line": 15,
        "code": 8010,
        "message": "Type annotations can only be used in TypeScript files."
      },
      {
        "line": 5,
        "code": 1473,
        "message": "An import declaration can only be used at the top level of a module."
      },
      {
        "line": 15,
        "code": 2416,
        "message": "Property 'b' in type 'B' is not assignable to the same property in base type 'I'.\n  Type '(o: Other) => void' is not assignable to type '(o: Other) => Other'.\n    Type 'void' is not assignable to type 'Other'."
      },
      {
        "line": 15,
        "code": 2304,
        "message": "Cannot find name 'Other'."
      }
    ]
    ```

- INFO [info] the content after applying the fix

    ```json
    {
      "lines": [
        "meta {",
        "  name: spike",
        "}",
        "",
        "script:pre-request {",
        "import { Other } from \"./types\";",
        "",
        "  const unused = 1;",
        "}",
        "",
        "tests {",
        "  /** @type {number} */ const canary = \"canary\";",
        "  /** @typedef {import(\"./types\").I} I */",
        "  /** @implements {I} */",
        "  class B {",
        "      b(o: Other) {",
        "          throw new Error(\"Method not implemented.\");",
        "      }",
        "  }",
        "}",
        ""
      ]
    }
    ```

- **FAIL** [claim] no `import` statement ends up within a block (the plan expects edits outside of verbatim spans to be dropped)

    ```json
    {
      "actions": [
        "Implement interface 'I'",
        "Implement interface 'I'"
      ],
      "edits": [
        {
          "range": {
            "start": {
              "line": 12,
              "character": 11
            },
            "end": {
              "line": 12,
              "character": 11
            }
          },
          "newText": "\n      b(o: Other) {\n          throw new Error(\"Method not implemented.\");\n      }"
        },
        {
          "range": {
            "start": {
              "line": 4,
              "character": 20
            },
            "end": {
              "line": 4,
              "character": 20
            }
          },
          "newText": "\nimport { Other } from \"./types\";\n"
        }
      ],
      "lines": [
        "meta {",
        "  name: spike",
        "}",
        "",
        "script:pre-request {",
        "import { Other } from \"./types\";",
        "",
        "  const unused = 1;",
        "}",
        "",
        "tests {",
        "  /** @type {number} */ const canary = \"canary\";",
        "  /** @typedef {import(\"./types\").I} I */",
        "  /** @implements {I} */",
        "  class B {",
        "      b(o: Other) {",
        "          throw new Error(\"Method not implemented.\");",
        "      }",
        "  }",
        "}",
        ""
      ]
    }
    ```


## a7-missing-import (assumption 7): Quick fix for a missing import

- **FAIL** [claim] no `import` statement ends up within a block (the plan expects edits outside of verbatim spans to be dropped)

    ```json
    {
      "actions": [
        "Add import from \"./lib/helper\""
      ],
      "edits": [
        {
          "range": {
            "start": {
              "line": 4,
              "character": 7
            },
            "end": {
              "line": 4,
              "character": 7
            }
          },
          "newText": "\nimport { helper } from \"./lib/helper\";\n"
        }
      ],
      "lines": [
        "meta {",
        "  name: spike",
        "}",
        "",
        "tests {",
        "import { helper } from \"./lib/helper\";",
        "",
        "  /** @type {number} */ const canary = \"canary\";",
        "  helper();",
        "}",
        ""
      ]
    }
    ```

- INFO [info] errors after applying it

    ```json
    [
      {
        "line": 5,
        "code": 1473,
        "message": "An import declaration can only be used at the top level of a module."
      },
      {
        "line": 5,
        "code": 2307,
        "message": "Cannot find module './lib/helper' or its corresponding type declarations."
      }
    ]
    ```


## a7-plain-js (assumption 7): Control: the same fix in a plain `.js` file

- INFO [info] what TS does without a content mapper

    ```json
    {
      "errorsAfter": [
        {
          "line": 5,
          "code": 8010,
          "message": "Type annotations can only be used in TypeScript files."
        },
        {
          "line": 6,
          "code": 8010,
          "message": "Type annotations can only be used in TypeScript files."
        },
        {
          "line": 5,
          "code": 2564,
          "message": "Property 'a' has no initializer and is not definitely assigned in the constructor."
        }
      ],
      "lines": [
        "// @ts-check",
        "/** @type {number} */ const canary = \"canary\";",
        "/** @typedef {{ a: string, b(x: number): void }} I */",
        "/** @implements {I} */",
        "class B {",
        "    a: string;",
        "    b(x: number) {",
        "        throw new Error(\"Method not implemented.\");",
        "    }",
        "}",
        ""
      ]
    }
    ```


## a7-plain-js-crlf (assumption 7): Control: line breaks of the same fix in a plain `.js` file with CRLF

- INFO [info] line breaks of the edits and the result

    ```json
    {
      "editsWithLfOnly": 2,
      "resultHasLfOnly": false
    }
    ```

