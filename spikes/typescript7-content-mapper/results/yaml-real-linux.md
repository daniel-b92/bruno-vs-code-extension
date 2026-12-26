# Results: yaml-real (linux)

- os: Linux 7.0.0-56-generic (linux-x64)
- node: v24.23.0
- vscode: 1.151.1

## a5-real-only-extension (assumption 5): The extension, no other Yaml extension

- PASS [control] Typescript handles the script of the request on both servers
- PASS [claim] plain Yaml: `highlights` as today
- PASS [claim] plain Yaml: `symbols` as today
- PASS [claim] plain Yaml: `visibleLinesWhenFolded` as today
- PASS [claim] plain Yaml: `selections` as today
- PASS [claim] plain Yaml: `suggestions` as today
- PASS [claim] plain Yaml: `formatting` as today
- PASS [claim] plain Yaml: `formatOnSave` as today
- PASS [claim] plain Yaml: `diagnostics` as today
- PASS [claim] plain Yaml: `formatOnSaveByTheExtension` as today
- PASS [claim] request, Yaml part: `highlights` as today
- PASS [claim] request, Yaml part: `symbols` as today
- PASS [claim] request, Yaml part: `visibleLinesWhenFolded` as today
- PASS [claim] request, Yaml part: `selections` as today
- PASS [claim] request, Yaml part: `suggestions` as today
- **FAIL** [claim] request, Yaml part: `formatting` as today

    ```json
    {
      "today": {
        "quickPick": [],
        "prompt": [],
        "messageInEditor": [],
        "changedText": false
      },
      "typescript7": {
        "quickPick": [
          "Select a default formatter for 'YAML' files"
        ],
        "prompt": [
          "2 Results TypeScript 7TypeScriptTeam.native-preview bru-as-code (Bruno collections)daniel-b92.bru-as-code"
        ],
        "messageInEditor": [],
        "changedText": false
      },
      "typescript7WithHighlightMiddleware": {
        "quickPick": [
          "Select a default formatter for 'YAML' files"
        ],
        "prompt": [
          "2 Results TypeScript 7TypeScriptTeam.native-preview bru-as-code (Bruno collections)daniel-b92.bru-as-code"
        ],
        "messageInEditor": [],
        "changedText": false
      }
    }
    ```

- **FAIL** [claim] request, Yaml part: `formatOnSave` as today

    ```json
    {
      "today": {
        "formatted": false,
        "quickPick": [],
        "notifications": []
      },
      "typescript7": {
        "formatted": false,
        "quickPick": [],
        "notifications": [
          "There are multiple formatters for 'YAML' files. One of them should be configured as default formatter."
        ]
      },
      "typescript7WithHighlightMiddleware": {
        "formatted": false,
        "quickPick": [],
        "notifications": [
          "There are multiple formatters for 'YAML' files. One of them should be configured as default formatter."
        ]
      }
    }
    ```

- PASS [claim] request, Yaml part: `diagnostics` as today
- **FAIL** [claim] request, Yaml part: `formatOnSaveByTheExtension` as today

    ```json
    {
      "today": true,
      "typescript7": false,
      "typescript7WithHighlightMiddleware": false
    }
    ```

- PASS [claim] request, script: `highlights` as today
- PASS [claim] request, script: `symbols` as today
- PASS [claim] request, script: `visibleLinesWhenFolded` as today
- PASS [claim] request, script: `selections` as today
- PASS [claim] request, script: `suggestions` as today
- **FAIL** [claim] request, script: `formatting` as today

    ```json
    {
      "today": {
        "quickPick": [],
        "prompt": [],
        "messageInEditor": [],
        "changedText": false
      },
      "typescript7": {
        "quickPick": [
          "Select a default formatter for 'YAML' files"
        ],
        "prompt": [
          "2 Results TypeScript 7TypeScriptTeam.native-preview bru-as-code (Bruno collections)daniel-b92.bru-as-code"
        ],
        "messageInEditor": [],
        "changedText": false
      },
      "typescript7WithHighlightMiddleware": {
        "quickPick": [
          "Select a default formatter for 'YAML' files"
        ],
        "prompt": [
          "2 Results TypeScript 7TypeScriptTeam.native-preview bru-as-code (Bruno collections)daniel-b92.bru-as-code"
        ],
        "messageInEditor": [],
        "changedText": false
      }
    }
    ```

- **FAIL** [claim] request, script: `formatOnSave` as today

    ```json
    {
      "today": {
        "formatted": false,
        "quickPick": [],
        "notifications": []
      },
      "typescript7": {
        "formatted": false,
        "quickPick": [],
        "notifications": [
          "There are multiple formatters for 'YAML' files. One of them should be configured as default formatter."
        ]
      },
      "typescript7WithHighlightMiddleware": {
        "formatted": false,
        "quickPick": [],
        "notifications": [
          "There are multiple formatters for 'YAML' files. One of them should be configured as default formatter."
        ]
      }
    }
    ```

- PASS [claim] request, script: `diagnostics` as today
- **FAIL** [claim] request, script: `formatOnSaveByTheExtension` as today

    ```json
    {
      "today": true,
      "typescript7": false,
      "typescript7WithHighlightMiddleware": false
    }
    ```

- INFO [info] all observations

    ```json
    {
      "ts6": {
        "handled": true,
        "observations": {
          "plain Yaml": {
            "highlights": {
              "wordHighlightText": 0,
              "wordHighlight": 0,
              "wordHighlightStrong": 0
            },
            "symbols": [],
            "visibleLinesWhenFolded": [
              "0-6"
            ],
            "selections": [
              "1:8-1:13",
              "1:2-1:13",
              "1:0-1:13"
            ],
            "suggestions": [],
            "formatting": {
              "quickPick": [],
              "prompt": [],
              "messageInEditor": [],
              "changedText": false
            },
            "formatOnSave": {
              "formatted": false,
              "quickPick": [],
              "notifications": []
            },
            "diagnostics": [],
            "formatOnSaveByTheExtension": false
          },
          "request, Yaml part": {
            "highlights": {
              "wordHighlightText": 0,
              "wordHighlight": 0,
              "wordHighlightStrong": 0
            },
            "symbols": [
              "alpha",
              "test(\"status\") callback"
            ],
            "visibleLinesWhenFolded": [
              "0-6"
            ],
            "selections": [
              "1:8-1:13",
              "1:2-1:13",
              "1:0-1:13"
            ],
            "suggestions": [],
            "formatting": {
              "quickPick": [],
              "prompt": [],
              "messageInEditor": [],
              "changedText": false
            },
            "formatOnSave": {
              "formatted": false,
              "quickPick": [],
              "notifications": []
            },
            "diagnostics": [
              "undefined: Mandatory key 'seq' missing in Yaml map.",
              "undefined: Request type 'http' requires a 'http' section."
            ],
            "formatOnSaveByTheExtension": true
          },
          "request, script": {
            "highlights": {
              "wordHighlightText": 0,
              "wordHighlight": 1,
              "wordHighlightStrong": 1
            },
            "symbols": [
              "alpha",
              "test(\"status\") callback"
            ],
            "visibleLinesWhenFolded": [
              "0-6"
            ],
            "selections": [
              "9:10-9:15",
              "9:10-9:23",
              "9:10-9:25"
            ],
            "suggestions": [
              "alpha const alpha: 1",
              "addEventListener",
              "alert",
              "as",
              "async",
              "atob",
              "await",
              "AbortController"
            ],
            "formatting": {
              "quickPick": [],
              "prompt": [],
              "messageInEditor": [],
              "changedText": false
            },
            "formatOnSave": {
              "formatted": false,
              "quickPick": [],
              "notifications": []
            },
            "diagnostics": [
              "undefined: Mandatory key 'seq' missing in Yaml map.",
              "undefined: Request type 'http' requires a 'http' section."
            ],
            "formatOnSaveByTheExtension": true
          }
        }
      },
      "ts7": {
        "handled": true,
        "observations": {
          "plain Yaml": {
            "highlights": {
              "wordHighlightText": 0,
              "wordHighlight": 0,
              "wordHighlightStrong": 0
            },
            "symbols": [],
            "visibleLinesWhenFolded": [
              "0-6"
            ],
            "selections": [
              "1:8-1:13",
              "1:2-1:13",
              "1:0-1:13"
            ],
            "suggestions": [],
            "formatting": {
              "quickPick": [],
              "prompt": [],
              "messageInEditor": [],
              "changedText": false
            },
            "formatOnSave": {
              "formatted": false,
              "quickPick": [],
              "notifications": []
            },
            "diagnostics": [],
            "formatOnSaveByTheExtension": false
          },
          "request, Yaml part": {
            "highlights": {
              "wordHighlightText": 0,
              "wordHighlight": 0,
              "wordHighlightStrong": 0
            },
            "symbols": [
              "alpha",
              "test(\"status\") callback"
            ],
            "visibleLinesWhenFolded": [
              "0-6"
            ],
            "selections": [
              "1:8-1:13",
              "1:2-1:13",
              "1:0-1:13"
            ],
            "suggestions": [],
            "formatting": {
              "quickPick": [
                "Select a default formatter for 'YAML' files"
              ],
              "prompt": [
                "2 Results TypeScript 7TypeScriptTeam.native-preview bru-as-code (Bruno collections)daniel-b92.bru-as-code"
              ],
              "messageInEditor": [],
              "changedText": false
            },
            "formatOnSave": {
              "formatted": false,
              "quickPick": [],
              "notifications": [
                "There are multiple formatters for 'YAML' files. One of them should be configured as default formatter."
              ]
            },
            "diagnostics": [
              "undefined: Mandatory key 'seq' missing in Yaml map.",
              "undefined: Request type 'http' requires a 'http' section."
            ],
            "formatOnSaveByTheExtension": false
          },
          "request, script": {
            "highlights": {
              "wordHighlightText": 0,
              "wordHighlight": 1,
              "wordHighlightStrong": 1
            },
            "symbols": [
              "alpha",
              "test(\"status\") callback"
            ],
            "visibleLinesWhenFolded": [
              "0-6"
            ],
            "selections": [
              "9:10-9:15",
              "9:10-9:23",
              "9:10-9:25"
            ],
            "suggestions": [
              "alpha const alpha: 1",
              "addEventListener",
              "alert",
              "as",
              "async",
              "atob",
              "await",
              "AbortController"
            ],
            "formatting": {
              "quickPick": [
                "Select a default formatter for 'YAML' files"
              ],
              "prompt": [
                "2 Results TypeScript 7TypeScriptTeam.native-preview bru-as-code (Bruno collections)daniel-b92.bru-as-code"
              ],
              "messageInEditor": [],
              "changedText": false
            },
            "formatOnSave": {
              "formatted": false,
              "quickPick": [],
              "notifications": [
                "There are multiple formatters for 'YAML' files. One of them should be configured as default formatter."
              ]
            },
            "diagnostics": [
              "undefined: Mandatory key 'seq' missing in Yaml map.",
              "undefined: Request type 'http' requires a 'http' section."
            ],
            "formatOnSaveByTheExtension": false
          }
        },
        "withMiddleware": {
          "plain Yaml": {
            "highlights": {
              "wordHighlightText": 2,
              "wordHighlight": 0,
              "wordHighlightStrong": 0
            },
            "symbols": [],
            "visibleLinesWhenFolded": [
              "0-6"
            ],
            "selections": [
              "1:8-1:13",
              "1:2-1:13",
              "1:0-1:13"
            ],
            "suggestions": [],
            "formatting": {
              "quickPick": [],
              "prompt": [],
              "messageInEditor": [],
              "changedText": false
            },
            "formatOnSave": {
              "formatted": false,
              "quickPick": [],
              "notifications": []
            },
            "diagnostics": [],
            "formatOnSaveByTheExtension": false
          },
          "request, Yaml part": {
            "highlights": {
              "wordHighlightText": 2,
              "wordHighlight": 0,
              "wordHighlightStrong": 0
            },
            "symbols": [
              "alpha",
              "test(\"status\") callback"
            ],
            "visibleLinesWhenFolded": [
              "0-6"
            ],
            "selections": [
              "1:8-1:13",
              "1:2-1:13",
              "1:0-1:13"
            ],
            "suggestions": [],
            "formatting": {
              "quickPick": [
                "Select a default formatter for 'YAML' files"
              ],
              "prompt": [
                "2 Results TypeScript 7TypeScriptTeam.native-preview bru-as-code (Bruno collections)daniel-b92.bru-as-code"
              ],
              "messageInEditor": [],
              "changedText": false
            },
            "formatOnSave": {
              "formatted": false,
              "quickPick": [],
              "notifications": [
                "There are multiple formatters for 'YAML' files. One of them should be configured as default formatter."
              ]
            },
            "diagnostics": [
              "undefined: Mandatory key 'seq' missing in Yaml map.",
              "undefined: Request type 'http' requires a 'http' section."
            ],
            "formatOnSaveByTheExtension": false
          },
          "request, script": {
            "highlights": {
              "wordHighlightText": 0,
              "wordHighlight": 1,
              "wordHighlightStrong": 1
            },
            "symbols": [
              "alpha",
              "test(\"status\") callback"
            ],
            "visibleLinesWhenFolded": [
              "0-6"
            ],
            "selections": [
              "9:10-9:15",
              "9:10-9:23",
              "9:10-9:25"
            ],
            "suggestions": [
              "alpha const alpha: 1",
              "addEventListener",
              "alert",
              "as",
              "async",
              "atob",
              "await",
              "AbortController"
            ],
            "formatting": {
              "quickPick": [
                "Select a default formatter for 'YAML' files"
              ],
              "prompt": [
                "2 Results TypeScript 7TypeScriptTeam.native-preview bru-as-code (Bruno collections)daniel-b92.bru-as-code"
              ],
              "messageInEditor": [],
              "changedText": false
            },
            "formatOnSave": {
              "formatted": false,
              "quickPick": [],
              "notifications": [
                "There are multiple formatters for 'YAML' files. One of them should be configured as default formatter."
              ]
            },
            "diagnostics": [
              "undefined: Mandatory key 'seq' missing in Yaml map.",
              "undefined: Request type 'http' requires a 'http' section."
            ],
            "formatOnSaveByTheExtension": false
          }
        }
      }
    }
    ```


## a5-real-default-formatter (assumption 5): The extension is configured as default formatter for Yaml on TS 7, no other Yaml extension

- PASS [control] Typescript handles the script of the request on both servers
- PASS [claim] plain Yaml: `highlights` as today
- PASS [claim] plain Yaml: `symbols` as today
- PASS [claim] plain Yaml: `visibleLinesWhenFolded` as today
- PASS [claim] plain Yaml: `selections` as today
- PASS [claim] plain Yaml: `suggestions` as today
- **FAIL** [claim] plain Yaml: `formatting` as today

    ```json
    {
      "today": {
        "quickPick": [],
        "prompt": [],
        "messageInEditor": [],
        "changedText": false
      },
      "typescript7": {
        "quickPick": [
          "Select a default formatter for 'YAML' files"
        ],
        "prompt": [
          "1 Results TypeScript 7TypeScriptTeam.native-preview"
        ],
        "messageInEditor": [],
        "changedText": false
      },
      "typescript7WithHighlightMiddleware": {
        "quickPick": [
          "Select a default formatter for 'YAML' files"
        ],
        "prompt": [
          "1 Results TypeScript 7TypeScriptTeam.native-preview"
        ],
        "messageInEditor": [],
        "changedText": false
      }
    }
    ```

- **FAIL** [claim] plain Yaml: `formatOnSave` as today

    ```json
    {
      "today": {
        "formatted": false,
        "quickPick": [],
        "notifications": []
      },
      "typescript7": {
        "formatted": false,
        "quickPick": [],
        "notifications": [
          "Extension 'bru-as-code (Bruno collections)' is configured as formatter but it cannot format 'YAML'-files"
        ]
      },
      "typescript7WithHighlightMiddleware": {
        "formatted": false,
        "quickPick": [],
        "notifications": [
          "Extension 'bru-as-code (Bruno collections)' is configured as formatter but it cannot format 'YAML'-files"
        ]
      }
    }
    ```

- PASS [claim] plain Yaml: `diagnostics` as today
- PASS [claim] plain Yaml: `formatOnSaveByTheExtension` as today
- PASS [claim] request, Yaml part: `highlights` as today
- PASS [claim] request, Yaml part: `symbols` as today
- PASS [claim] request, Yaml part: `visibleLinesWhenFolded` as today
- PASS [claim] request, Yaml part: `selections` as today
- PASS [claim] request, Yaml part: `suggestions` as today
- PASS [claim] request, Yaml part: `formatting` as today
- PASS [claim] request, Yaml part: `formatOnSave` as today
- PASS [claim] request, Yaml part: `diagnostics` as today
- PASS [claim] request, Yaml part: `formatOnSaveByTheExtension` as today
- PASS [claim] request, script: `highlights` as today
- PASS [claim] request, script: `symbols` as today
- PASS [claim] request, script: `visibleLinesWhenFolded` as today
- PASS [claim] request, script: `selections` as today
- PASS [claim] request, script: `suggestions` as today
- PASS [claim] request, script: `formatting` as today
- PASS [claim] request, script: `formatOnSave` as today
- PASS [claim] request, script: `diagnostics` as today
- PASS [claim] request, script: `formatOnSaveByTheExtension` as today
- INFO [info] all observations

    ```json
    {
      "ts6": {
        "handled": true,
        "observations": {
          "plain Yaml": {
            "highlights": {
              "wordHighlightText": 0,
              "wordHighlight": 0,
              "wordHighlightStrong": 0
            },
            "symbols": [],
            "visibleLinesWhenFolded": [
              "0-6"
            ],
            "selections": [
              "1:8-1:13",
              "1:2-1:13",
              "1:0-1:13"
            ],
            "suggestions": [],
            "formatting": {
              "quickPick": [],
              "prompt": [],
              "messageInEditor": [],
              "changedText": false
            },
            "formatOnSave": {
              "formatted": false,
              "quickPick": [],
              "notifications": []
            },
            "diagnostics": [],
            "formatOnSaveByTheExtension": false
          },
          "request, Yaml part": {
            "highlights": {
              "wordHighlightText": 0,
              "wordHighlight": 0,
              "wordHighlightStrong": 0
            },
            "symbols": [
              "alpha",
              "test(\"status\") callback"
            ],
            "visibleLinesWhenFolded": [
              "0-6"
            ],
            "selections": [
              "1:8-1:13",
              "1:2-1:13",
              "1:0-1:13"
            ],
            "suggestions": [],
            "formatting": {
              "quickPick": [],
              "prompt": [],
              "messageInEditor": [],
              "changedText": false
            },
            "formatOnSave": {
              "formatted": false,
              "quickPick": [],
              "notifications": []
            },
            "diagnostics": [
              "undefined: Mandatory key 'seq' missing in Yaml map.",
              "undefined: Request type 'http' requires a 'http' section."
            ],
            "formatOnSaveByTheExtension": true
          },
          "request, script": {
            "highlights": {
              "wordHighlightText": 0,
              "wordHighlight": 1,
              "wordHighlightStrong": 1
            },
            "symbols": [
              "alpha",
              "test(\"status\") callback"
            ],
            "visibleLinesWhenFolded": [
              "0-6"
            ],
            "selections": [
              "9:10-9:15",
              "9:10-9:23",
              "9:10-9:25"
            ],
            "suggestions": [
              "alpha const alpha: 1",
              "addEventListener",
              "alert",
              "as",
              "async",
              "atob",
              "await",
              "AbortController"
            ],
            "formatting": {
              "quickPick": [],
              "prompt": [],
              "messageInEditor": [],
              "changedText": false
            },
            "formatOnSave": {
              "formatted": false,
              "quickPick": [],
              "notifications": []
            },
            "diagnostics": [
              "undefined: Mandatory key 'seq' missing in Yaml map.",
              "undefined: Request type 'http' requires a 'http' section."
            ],
            "formatOnSaveByTheExtension": true
          }
        }
      },
      "ts7": {
        "handled": true,
        "observations": {
          "plain Yaml": {
            "highlights": {
              "wordHighlightText": 0,
              "wordHighlight": 0,
              "wordHighlightStrong": 0
            },
            "symbols": [],
            "visibleLinesWhenFolded": [
              "0-6"
            ],
            "selections": [
              "1:8-1:13",
              "1:2-1:13",
              "1:0-1:13"
            ],
            "suggestions": [],
            "formatting": {
              "quickPick": [
                "Select a default formatter for 'YAML' files"
              ],
              "prompt": [
                "1 Results TypeScript 7TypeScriptTeam.native-preview"
              ],
              "messageInEditor": [],
              "changedText": false
            },
            "formatOnSave": {
              "formatted": false,
              "quickPick": [],
              "notifications": [
                "Extension 'bru-as-code (Bruno collections)' is configured as formatter but it cannot format 'YAML'-files"
              ]
            },
            "diagnostics": [],
            "formatOnSaveByTheExtension": false
          },
          "request, Yaml part": {
            "highlights": {
              "wordHighlightText": 0,
              "wordHighlight": 0,
              "wordHighlightStrong": 0
            },
            "symbols": [
              "alpha",
              "test(\"status\") callback"
            ],
            "visibleLinesWhenFolded": [
              "0-6"
            ],
            "selections": [
              "1:8-1:13",
              "1:2-1:13",
              "1:0-1:13"
            ],
            "suggestions": [],
            "formatting": {
              "quickPick": [],
              "prompt": [],
              "messageInEditor": [],
              "changedText": false
            },
            "formatOnSave": {
              "formatted": false,
              "quickPick": [],
              "notifications": []
            },
            "diagnostics": [
              "undefined: Mandatory key 'seq' missing in Yaml map.",
              "undefined: Request type 'http' requires a 'http' section."
            ],
            "formatOnSaveByTheExtension": true
          },
          "request, script": {
            "highlights": {
              "wordHighlightText": 0,
              "wordHighlight": 1,
              "wordHighlightStrong": 1
            },
            "symbols": [
              "alpha",
              "test(\"status\") callback"
            ],
            "visibleLinesWhenFolded": [
              "0-6"
            ],
            "selections": [
              "9:10-9:15",
              "9:10-9:23",
              "9:10-9:25"
            ],
            "suggestions": [
              "alpha const alpha: 1",
              "addEventListener",
              "alert",
              "as",
              "async",
              "atob",
              "await",
              "AbortController"
            ],
            "formatting": {
              "quickPick": [],
              "prompt": [],
              "messageInEditor": [],
              "changedText": false
            },
            "formatOnSave": {
              "formatted": false,
              "quickPick": [],
              "notifications": []
            },
            "diagnostics": [
              "undefined: Mandatory key 'seq' missing in Yaml map.",
              "undefined: Request type 'http' requires a 'http' section."
            ],
            "formatOnSaveByTheExtension": true
          }
        },
        "withMiddleware": {
          "plain Yaml": {
            "highlights": {
              "wordHighlightText": 2,
              "wordHighlight": 0,
              "wordHighlightStrong": 0
            },
            "symbols": [],
            "visibleLinesWhenFolded": [
              "0-6"
            ],
            "selections": [
              "1:8-1:13",
              "1:2-1:13",
              "1:0-1:13"
            ],
            "suggestions": [],
            "formatting": {
              "quickPick": [
                "Select a default formatter for 'YAML' files"
              ],
              "prompt": [
                "1 Results TypeScript 7TypeScriptTeam.native-preview"
              ],
              "messageInEditor": [],
              "changedText": false
            },
            "formatOnSave": {
              "formatted": false,
              "quickPick": [],
              "notifications": [
                "Extension 'bru-as-code (Bruno collections)' is configured as formatter but it cannot format 'YAML'-files"
              ]
            },
            "diagnostics": [],
            "formatOnSaveByTheExtension": false
          },
          "request, Yaml part": {
            "highlights": {
              "wordHighlightText": 2,
              "wordHighlight": 0,
              "wordHighlightStrong": 0
            },
            "symbols": [
              "alpha",
              "test(\"status\") callback"
            ],
            "visibleLinesWhenFolded": [
              "0-6"
            ],
            "selections": [
              "1:8-1:13",
              "1:2-1:13",
              "1:0-1:13"
            ],
            "suggestions": [],
            "formatting": {
              "quickPick": [],
              "prompt": [],
              "messageInEditor": [],
              "changedText": false
            },
            "formatOnSave": {
              "formatted": false,
              "quickPick": [],
              "notifications": []
            },
            "diagnostics": [
              "undefined: Mandatory key 'seq' missing in Yaml map.",
              "undefined: Request type 'http' requires a 'http' section."
            ],
            "formatOnSaveByTheExtension": true
          },
          "request, script": {
            "highlights": {
              "wordHighlightText": 0,
              "wordHighlight": 1,
              "wordHighlightStrong": 1
            },
            "symbols": [
              "alpha",
              "test(\"status\") callback"
            ],
            "visibleLinesWhenFolded": [
              "0-6"
            ],
            "selections": [
              "9:10-9:15",
              "9:10-9:23",
              "9:10-9:25"
            ],
            "suggestions": [
              "alpha const alpha: 1",
              "addEventListener",
              "alert",
              "as",
              "async",
              "atob",
              "await",
              "AbortController"
            ],
            "formatting": {
              "quickPick": [],
              "prompt": [],
              "messageInEditor": [],
              "changedText": false
            },
            "formatOnSave": {
              "formatted": false,
              "quickPick": [],
              "notifications": []
            },
            "diagnostics": [
              "undefined: Mandatory key 'seq' missing in Yaml map.",
              "undefined: Request type 'http' requires a 'http' section."
            ],
            "formatOnSaveByTheExtension": true
          }
        }
      }
    }
    ```


## a5-real-other-providers (assumption 5): The extension and stand-ins for another Yaml extension

- PASS [control] Typescript handles the script of the request on both servers
- **FAIL** [claim] plain Yaml: `highlights` as today

    ```json
    {
      "today": {
        "wordHighlightText": 0,
        "wordHighlight": 0,
        "wordHighlightStrong": 1
      },
      "typescript7": {
        "wordHighlightText": 0,
        "wordHighlight": 0,
        "wordHighlightStrong": 0
      },
      "typescript7WithHighlightMiddleware": {
        "wordHighlightText": 0,
        "wordHighlight": 0,
        "wordHighlightStrong": 1
      }
    }
    ```

- PASS [claim] plain Yaml: `symbols` as today
- PASS [claim] plain Yaml: `visibleLinesWhenFolded` as today
- PASS [claim] plain Yaml: `selections` as today
- PASS [claim] plain Yaml: `suggestions` as today
- **FAIL** [claim] plain Yaml: `formatting` as today

    ```json
    {
      "today": {
        "quickPick": [],
        "prompt": [],
        "messageInEditor": [],
        "changedText": true
      },
      "typescript7": {
        "quickPick": [
          "Select a default formatter for 'YAML' files"
        ],
        "prompt": [
          "2 Results TypeScript 7TypeScriptTeam.native-preview bruno-stand-insspike.bruno-stand-ins"
        ],
        "messageInEditor": [],
        "changedText": false
      },
      "typescript7WithHighlightMiddleware": {
        "quickPick": [
          "Select a default formatter for 'YAML' files"
        ],
        "prompt": [
          "2 Results TypeScript 7TypeScriptTeam.native-preview bruno-stand-insspike.bruno-stand-ins"
        ],
        "messageInEditor": [],
        "changedText": false
      }
    }
    ```

- **FAIL** [claim] plain Yaml: `formatOnSave` as today

    ```json
    {
      "today": {
        "formatted": true,
        "quickPick": [],
        "notifications": []
      },
      "typescript7": {
        "formatted": false,
        "quickPick": [],
        "notifications": [
          "There are multiple formatters for 'YAML' files. One of them should be configured as default formatter."
        ]
      },
      "typescript7WithHighlightMiddleware": {
        "formatted": false,
        "quickPick": [],
        "notifications": [
          "There are multiple formatters for 'YAML' files. One of them should be configured as default formatter."
        ]
      }
    }
    ```

- PASS [claim] plain Yaml: `diagnostics` as today
- PASS [claim] plain Yaml: `formatOnSaveByTheExtension` as today
- **FAIL** [claim] request, Yaml part: `highlights` as today

    ```json
    {
      "today": {
        "wordHighlightText": 0,
        "wordHighlight": 0,
        "wordHighlightStrong": 1
      },
      "typescript7": {
        "wordHighlightText": 0,
        "wordHighlight": 0,
        "wordHighlightStrong": 0
      },
      "typescript7WithHighlightMiddleware": {
        "wordHighlightText": 0,
        "wordHighlight": 0,
        "wordHighlightStrong": 1
      }
    }
    ```

- PASS [claim] request, Yaml part: `symbols` as today
- PASS [claim] request, Yaml part: `visibleLinesWhenFolded` as today
- PASS [claim] request, Yaml part: `selections` as today
- PASS [claim] request, Yaml part: `suggestions` as today
- **FAIL** [claim] request, Yaml part: `formatting` as today

    ```json
    {
      "today": {
        "quickPick": [
          "Select a default formatter for 'YAML' files"
        ],
        "prompt": [
          "2 Results bru-as-code (Bruno collections)daniel-b92.bru-as-code bruno-stand-insspike.bruno-stand-ins"
        ],
        "messageInEditor": [],
        "changedText": false
      },
      "typescript7": {
        "quickPick": [
          "Select a default formatter for 'YAML' files"
        ],
        "prompt": [
          "3 Results TypeScript 7TypeScriptTeam.native-preview bru-as-code (Bruno collections)daniel-b92.bru-as-code bruno-stand-insspike.bruno-stand-ins"
        ],
        "messageInEditor": [],
        "changedText": false
      },
      "typescript7WithHighlightMiddleware": {
        "quickPick": [
          "Select a default formatter for 'YAML' files"
        ],
        "prompt": [
          "3 Results TypeScript 7TypeScriptTeam.native-preview bru-as-code (Bruno collections)daniel-b92.bru-as-code bruno-stand-insspike.bruno-stand-ins"
        ],
        "messageInEditor": [],
        "changedText": false
      }
    }
    ```

- PASS [claim] request, Yaml part: `formatOnSave` as today
- PASS [claim] request, Yaml part: `diagnostics` as today
- PASS [claim] request, Yaml part: `formatOnSaveByTheExtension` as today
- **FAIL** [claim] request, script: `highlights` as today

    ```json
    {
      "today": {
        "wordHighlightText": 0,
        "wordHighlight": 0,
        "wordHighlightStrong": 0
      },
      "typescript7": {
        "wordHighlightText": 0,
        "wordHighlight": 1,
        "wordHighlightStrong": 1
      },
      "typescript7WithHighlightMiddleware": {
        "wordHighlightText": 0,
        "wordHighlight": 1,
        "wordHighlightStrong": 1
      }
    }
    ```

- PASS [claim] request, script: `symbols` as today
- PASS [claim] request, script: `visibleLinesWhenFolded` as today
- PASS [claim] request, script: `selections` as today
- PASS [claim] request, script: `suggestions` as today
- **FAIL** [claim] request, script: `formatting` as today

    ```json
    {
      "today": {
        "quickPick": [
          "Select a default formatter for 'YAML' files"
        ],
        "prompt": [
          "2 Results bru-as-code (Bruno collections)daniel-b92.bru-as-code bruno-stand-insspike.bruno-stand-ins"
        ],
        "messageInEditor": [],
        "changedText": false
      },
      "typescript7": {
        "quickPick": [
          "Select a default formatter for 'YAML' files"
        ],
        "prompt": [
          "3 Results TypeScript 7TypeScriptTeam.native-preview bru-as-code (Bruno collections)daniel-b92.bru-as-code bruno-stand-insspike.bruno-stand-ins"
        ],
        "messageInEditor": [],
        "changedText": false
      },
      "typescript7WithHighlightMiddleware": {
        "quickPick": [
          "Select a default formatter for 'YAML' files"
        ],
        "prompt": [
          "3 Results TypeScript 7TypeScriptTeam.native-preview bru-as-code (Bruno collections)daniel-b92.bru-as-code bruno-stand-insspike.bruno-stand-ins"
        ],
        "messageInEditor": [],
        "changedText": false
      }
    }
    ```

- PASS [claim] request, script: `formatOnSave` as today
- PASS [claim] request, script: `diagnostics` as today
- PASS [claim] request, script: `formatOnSaveByTheExtension` as today
- INFO [info] all observations

    ```json
    {
      "ts6": {
        "handled": true,
        "observations": {
          "plain Yaml": {
            "highlights": {
              "wordHighlightText": 0,
              "wordHighlight": 0,
              "wordHighlightStrong": 1
            },
            "symbols": [
              "stand-in symbol"
            ],
            "visibleLinesWhenFolded": [
              "0-6"
            ],
            "selections": [
              "1:8-1:13",
              "1:2-1:13",
              "1:0-1:13"
            ],
            "suggestions": [],
            "formatting": {
              "quickPick": [],
              "prompt": [],
              "messageInEditor": [],
              "changedText": true
            },
            "formatOnSave": {
              "formatted": true,
              "quickPick": [],
              "notifications": []
            },
            "diagnostics": [],
            "formatOnSaveByTheExtension": false
          },
          "request, Yaml part": {
            "highlights": {
              "wordHighlightText": 0,
              "wordHighlight": 0,
              "wordHighlightStrong": 1
            },
            "symbols": [
              "stand-in symbol",
              "alpha",
              "test(\"status\") callback"
            ],
            "visibleLinesWhenFolded": [
              "0-6"
            ],
            "selections": [
              "1:8-1:13",
              "1:2-1:13",
              "1:0-1:13"
            ],
            "suggestions": [],
            "formatting": {
              "quickPick": [
                "Select a default formatter for 'YAML' files"
              ],
              "prompt": [
                "2 Results bru-as-code (Bruno collections)daniel-b92.bru-as-code bruno-stand-insspike.bruno-stand-ins"
              ],
              "messageInEditor": [],
              "changedText": false
            },
            "formatOnSave": {
              "formatted": false,
              "quickPick": [],
              "notifications": [
                "There are multiple formatters for 'YAML' files. One of them should be configured as default formatter."
              ]
            },
            "diagnostics": [
              "undefined: Mandatory key 'seq' missing in Yaml map.",
              "undefined: Request type 'http' requires a 'http' section."
            ],
            "formatOnSaveByTheExtension": false
          },
          "request, script": {
            "highlights": {
              "wordHighlightText": 0,
              "wordHighlight": 0,
              "wordHighlightStrong": 0
            },
            "symbols": [
              "stand-in symbol",
              "alpha",
              "test(\"status\") callback"
            ],
            "visibleLinesWhenFolded": [
              "0-6"
            ],
            "selections": [
              "9:10-9:15",
              "9:10-9:23",
              "9:10-9:25"
            ],
            "suggestions": [
              "alpha const alpha: 1",
              "addEventListener",
              "alert",
              "as",
              "async",
              "atob",
              "await",
              "AbortController"
            ],
            "formatting": {
              "quickPick": [
                "Select a default formatter for 'YAML' files"
              ],
              "prompt": [
                "2 Results bru-as-code (Bruno collections)daniel-b92.bru-as-code bruno-stand-insspike.bruno-stand-ins"
              ],
              "messageInEditor": [],
              "changedText": false
            },
            "formatOnSave": {
              "formatted": false,
              "quickPick": [],
              "notifications": [
                "There are multiple formatters for 'YAML' files. One of them should be configured as default formatter."
              ]
            },
            "diagnostics": [
              "undefined: Mandatory key 'seq' missing in Yaml map.",
              "undefined: Request type 'http' requires a 'http' section."
            ],
            "formatOnSaveByTheExtension": false
          }
        }
      },
      "ts7": {
        "handled": true,
        "observations": {
          "plain Yaml": {
            "highlights": {
              "wordHighlightText": 0,
              "wordHighlight": 0,
              "wordHighlightStrong": 0
            },
            "symbols": [
              "stand-in symbol"
            ],
            "visibleLinesWhenFolded": [
              "0-6"
            ],
            "selections": [
              "1:8-1:13",
              "1:2-1:13",
              "1:0-1:13"
            ],
            "suggestions": [],
            "formatting": {
              "quickPick": [
                "Select a default formatter for 'YAML' files"
              ],
              "prompt": [
                "2 Results TypeScript 7TypeScriptTeam.native-preview bruno-stand-insspike.bruno-stand-ins"
              ],
              "messageInEditor": [],
              "changedText": false
            },
            "formatOnSave": {
              "formatted": false,
              "quickPick": [],
              "notifications": [
                "There are multiple formatters for 'YAML' files. One of them should be configured as default formatter."
              ]
            },
            "diagnostics": [],
            "formatOnSaveByTheExtension": false
          },
          "request, Yaml part": {
            "highlights": {
              "wordHighlightText": 0,
              "wordHighlight": 0,
              "wordHighlightStrong": 0
            },
            "symbols": [
              "stand-in symbol",
              "alpha",
              "test(\"status\") callback"
            ],
            "visibleLinesWhenFolded": [
              "0-6"
            ],
            "selections": [
              "1:8-1:13",
              "1:2-1:13",
              "1:0-1:13"
            ],
            "suggestions": [],
            "formatting": {
              "quickPick": [
                "Select a default formatter for 'YAML' files"
              ],
              "prompt": [
                "3 Results TypeScript 7TypeScriptTeam.native-preview bru-as-code (Bruno collections)daniel-b92.bru-as-code bruno-stand-insspike.bruno-stand-ins"
              ],
              "messageInEditor": [],
              "changedText": false
            },
            "formatOnSave": {
              "formatted": false,
              "quickPick": [],
              "notifications": [
                "There are multiple formatters for 'YAML' files. One of them should be configured as default formatter."
              ]
            },
            "diagnostics": [
              "undefined: Mandatory key 'seq' missing in Yaml map.",
              "undefined: Request type 'http' requires a 'http' section."
            ],
            "formatOnSaveByTheExtension": false
          },
          "request, script": {
            "highlights": {
              "wordHighlightText": 0,
              "wordHighlight": 1,
              "wordHighlightStrong": 1
            },
            "symbols": [
              "stand-in symbol",
              "alpha",
              "test(\"status\") callback"
            ],
            "visibleLinesWhenFolded": [
              "0-6"
            ],
            "selections": [
              "9:10-9:15",
              "9:10-9:23",
              "9:10-9:25"
            ],
            "suggestions": [
              "alpha const alpha: 1",
              "addEventListener",
              "alert",
              "as",
              "async",
              "atob",
              "await",
              "AbortController"
            ],
            "formatting": {
              "quickPick": [
                "Select a default formatter for 'YAML' files"
              ],
              "prompt": [
                "3 Results TypeScript 7TypeScriptTeam.native-preview bru-as-code (Bruno collections)daniel-b92.bru-as-code bruno-stand-insspike.bruno-stand-ins"
              ],
              "messageInEditor": [],
              "changedText": false
            },
            "formatOnSave": {
              "formatted": false,
              "quickPick": [],
              "notifications": [
                "There are multiple formatters for 'YAML' files. One of them should be configured as default formatter."
              ]
            },
            "diagnostics": [
              "undefined: Mandatory key 'seq' missing in Yaml map.",
              "undefined: Request type 'http' requires a 'http' section."
            ],
            "formatOnSaveByTheExtension": false
          }
        },
        "withMiddleware": {
          "plain Yaml": {
            "highlights": {
              "wordHighlightText": 0,
              "wordHighlight": 0,
              "wordHighlightStrong": 1
            },
            "symbols": [
              "stand-in symbol"
            ],
            "visibleLinesWhenFolded": [
              "0-6"
            ],
            "selections": [
              "1:8-1:13",
              "1:2-1:13",
              "1:0-1:13"
            ],
            "suggestions": [],
            "formatting": {
              "quickPick": [
                "Select a default formatter for 'YAML' files"
              ],
              "prompt": [
                "2 Results TypeScript 7TypeScriptTeam.native-preview bruno-stand-insspike.bruno-stand-ins"
              ],
              "messageInEditor": [],
              "changedText": false
            },
            "formatOnSave": {
              "formatted": false,
              "quickPick": [],
              "notifications": [
                "There are multiple formatters for 'YAML' files. One of them should be configured as default formatter."
              ]
            },
            "diagnostics": [],
            "formatOnSaveByTheExtension": false
          },
          "request, Yaml part": {
            "highlights": {
              "wordHighlightText": 0,
              "wordHighlight": 0,
              "wordHighlightStrong": 1
            },
            "symbols": [
              "stand-in symbol",
              "alpha",
              "test(\"status\") callback"
            ],
            "visibleLinesWhenFolded": [
              "0-6"
            ],
            "selections": [
              "1:8-1:13",
              "1:2-1:13",
              "1:0-1:13"
            ],
            "suggestions": [],
            "formatting": {
              "quickPick": [
                "Select a default formatter for 'YAML' files"
              ],
              "prompt": [
                "3 Results TypeScript 7TypeScriptTeam.native-preview bru-as-code (Bruno collections)daniel-b92.bru-as-code bruno-stand-insspike.bruno-stand-ins"
              ],
              "messageInEditor": [],
              "changedText": false
            },
            "formatOnSave": {
              "formatted": false,
              "quickPick": [],
              "notifications": [
                "There are multiple formatters for 'YAML' files. One of them should be configured as default formatter."
              ]
            },
            "diagnostics": [
              "undefined: Mandatory key 'seq' missing in Yaml map.",
              "undefined: Request type 'http' requires a 'http' section."
            ],
            "formatOnSaveByTheExtension": false
          },
          "request, script": {
            "highlights": {
              "wordHighlightText": 0,
              "wordHighlight": 1,
              "wordHighlightStrong": 1
            },
            "symbols": [
              "stand-in symbol",
              "alpha",
              "test(\"status\") callback"
            ],
            "visibleLinesWhenFolded": [
              "0-6"
            ],
            "selections": [
              "9:10-9:15",
              "9:10-9:23",
              "9:10-9:25"
            ],
            "suggestions": [
              "alpha const alpha: 1",
              "addEventListener",
              "alert",
              "as",
              "async",
              "atob",
              "await",
              "AbortController"
            ],
            "formatting": {
              "quickPick": [
                "Select a default formatter for 'YAML' files"
              ],
              "prompt": [
                "3 Results TypeScript 7TypeScriptTeam.native-preview bru-as-code (Bruno collections)daniel-b92.bru-as-code bruno-stand-insspike.bruno-stand-ins"
              ],
              "messageInEditor": [],
              "changedText": false
            },
            "formatOnSave": {
              "formatted": false,
              "quickPick": [],
              "notifications": [
                "There are multiple formatters for 'YAML' files. One of them should be configured as default formatter."
              ]
            },
            "diagnostics": [
              "undefined: Mandatory key 'seq' missing in Yaml map.",
              "undefined: Request type 'http' requires a 'http' section."
            ],
            "formatOnSaveByTheExtension": false
          }
        }
      }
    }
    ```

