# Results: vscode-a7-fix-all (linux)

- os: Linux 7.0.0-56-generic (linux-x64)
- node: v24.23.0
- vscode: 1.151.1
- typescript7Extension: 1.1.0
- typescript: 7.1.2

## a7-fix-all (assumption 7): `source.fixAll` (often run on save) with a missing import

- **FAIL** [claim] no `import` statement ends up within a block (the plan expects edits outside of verbatim spans to be dropped)

    ```json
    {
      "actions": [
        "Fix All"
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

