# Results: vscode-a5 (linux)

- os: Linux 7.0.0-56-generic (linux-x64)
- node: v24.23.0
- vscode: 1.151.1
- typescript7Extension: 1.1.0
- typescript: 7.1.2

## a5-yaml-only-typescript (assumption 5): No other Yaml extension

- PASS [control] after the registration, the script of the request is handled by Typescript
- **FAIL** [claim] plain Yaml: same highlights of occurrences

    ```json
    {
      "before": {
        "wordHighlightText": 2,
        "wordHighlight": 0,
        "wordHighlightStrong": 0
      },
      "after": {
        "wordHighlightText": 0,
        "wordHighlight": 0,
        "wordHighlightStrong": 0
      }
    }
    ```

- **FAIL** [claim] request, Yaml part: same highlights of occurrences

    ```json
    {
      "before": {
        "wordHighlightText": 2,
        "wordHighlight": 0,
        "wordHighlightStrong": 0
      },
      "after": {
        "wordHighlightText": 0,
        "wordHighlight": 0,
        "wordHighlightStrong": 0
      }
    }
    ```

- INFO [info] request, script: same highlights of occurrences

    ```json
    {
      "before": {
        "wordHighlightText": 2,
        "wordHighlight": 0,
        "wordHighlightStrong": 0
      },
      "after": {
        "wordHighlightText": 0,
        "wordHighlight": 1,
        "wordHighlightStrong": 1
      }
    }
    ```

- PASS [claim] plain Yaml: same outline symbols
- **FAIL** [claim] request, Yaml part: same outline symbols

    ```json
    {
      "before": [],
      "after": [
        "alpha",
        "test(\"status\") callback"
      ]
    }
    ```

- **FAIL** [claim] request, script: same outline symbols

    ```json
    {
      "before": [],
      "after": [
        "alpha",
        "test(\"status\") callback"
      ]
    }
    ```

- PASS [claim] plain Yaml: same behavior of "Format Document" (incl. prompts)
- PASS [claim] request, Yaml part: same behavior of "Format Document" (incl. prompts)
- PASS [claim] request, script: same behavior of "Format Document" (incl. prompts)
- **FAIL** [claim] plain Yaml: same folding

    ```json
    {
      "before": [
        "0-0",
        "3-3"
      ],
      "after": [
        "0-6"
      ]
    }
    ```

- **FAIL** [claim] request, Yaml part: same folding

    ```json
    {
      "before": [
        "0-0",
        "3-3"
      ],
      "after": [
        "0-6"
      ]
    }
    ```

- **FAIL** [claim] request, script: same folding

    ```json
    {
      "before": [
        "0-0",
        "3-3"
      ],
      "after": [
        "0-6"
      ]
    }
    ```

- PASS [claim] plain Yaml: same suggestions
- PASS [claim] request, Yaml part: same suggestions
- **FAIL** [claim] request, script: same suggestions

    ```json
    {
      "before": [],
      "after": [
        "alpha const alpha: 1",
        "addEventListener",
        "alert",
        "as",
        "async",
        "atob",
        "await",
        "AbortController"
      ]
    }
    ```

- PASS [claim] plain Yaml: same behavior of "Format on Save"
- PASS [claim] request, Yaml part: same behavior of "Format on Save"
- PASS [claim] request, script: same behavior of "Format on Save"
- PASS [claim] plain Yaml: same "Expand Selection"
- PASS [claim] request, Yaml part: same "Expand Selection"
- INFO [info] request, script: same "Expand Selection"

    ```json
    {
      "before": [
        "9:10-9:15",
        "9:10-9:26",
        "9:0-9:26"
      ],
      "after": [
        "9:10-9:15",
        "9:10-9:23",
        "9:10-9:25"
      ]
    }
    ```

- PASS [claim] plain Yaml: same diagnostics
- PASS [claim] request, Yaml part: same diagnostics
- PASS [claim] request, script: same diagnostics
- PASS [claim] plain Yaml: with the middleware of the plan, the highlights are as before
- PASS [claim] request, Yaml part: with the middleware of the plan, the highlights are as before
- INFO [info] request, script: with the middleware of the plan, the highlights are as before

    ```json
    {
      "before": {
        "wordHighlightText": 2,
        "wordHighlight": 0,
        "wordHighlightStrong": 0
      },
      "after": {
        "wordHighlightText": 0,
        "wordHighlight": 1,
        "wordHighlightStrong": 1
      }
    }
    ```

- PASS [claim] plain Yaml: with all workarounds, `highlights` as before
- PASS [claim] request, Yaml part: with all workarounds, `highlights` as before
- INFO [info] request, script: with all workarounds, `highlights` as before

    ```json
    {
      "before": {
        "wordHighlightText": 2,
        "wordHighlight": 0,
        "wordHighlightStrong": 0
      },
      "after": {
        "wordHighlightText": 0,
        "wordHighlight": 1,
        "wordHighlightStrong": 1
      }
    }
    ```

- PASS [claim] plain Yaml: with all workarounds, `visibleLinesWhenFolded` as before
- PASS [claim] request, Yaml part: with all workarounds, `visibleLinesWhenFolded` as before
- PASS [claim] request, script: with all workarounds, `visibleLinesWhenFolded` as before
- PASS [claim] plain Yaml: with all workarounds, `symbols` as before
- PASS [claim] request, Yaml part: with all workarounds, `symbols` as before
- PASS [claim] request, script: with all workarounds, `symbols` as before
- INFO [info] responses of the server that the middleware received (number of entries)

    ```json
    [
      "textDocument/documentHighlight plain/config.yml: 0",
      "textDocument/documentHighlight collection/request.yml: 2",
      "textDocument/documentHighlight collection/request.yml: 0",
      "textDocument/foldingRange collection/request.yml: 0",
      "textDocument/foldingRange plain/config.yml: 0"
    ]
    ```

- INFO [info] all observations

    ```json
    {
      "before": {
        "plain Yaml": {
          "highlights": {
            "wordHighlightText": 2,
            "wordHighlight": 0,
            "wordHighlightStrong": 0
          },
          "symbols": [],
          "visibleLinesWhenFolded": [
            "0-0",
            "3-3"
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
          "diagnostics": []
        },
        "request, Yaml part": {
          "highlights": {
            "wordHighlightText": 2,
            "wordHighlight": 0,
            "wordHighlightStrong": 0
          },
          "symbols": [],
          "visibleLinesWhenFolded": [
            "0-0",
            "3-3"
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
          "diagnostics": []
        },
        "request, script": {
          "highlights": {
            "wordHighlightText": 2,
            "wordHighlight": 0,
            "wordHighlightStrong": 0
          },
          "symbols": [],
          "visibleLinesWhenFolded": [
            "0-0",
            "3-3"
          ],
          "selections": [
            "9:10-9:15",
            "9:10-9:26",
            "9:0-9:26"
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
          "diagnostics": []
        }
      },
      "registered": {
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
          "diagnostics": []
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
          "diagnostics": []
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
          "diagnostics": []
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
          "diagnostics": []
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
          "diagnostics": []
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
          "diagnostics": []
        }
      },
      "withWorkarounds": {
        "plain Yaml": {
          "highlights": {
            "wordHighlightText": 2,
            "wordHighlight": 0,
            "wordHighlightStrong": 0
          },
          "symbols": [],
          "visibleLinesWhenFolded": [
            "0-0",
            "3-3"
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
          "diagnostics": []
        },
        "request, Yaml part": {
          "highlights": {
            "wordHighlightText": 2,
            "wordHighlight": 0,
            "wordHighlightStrong": 0
          },
          "symbols": [],
          "visibleLinesWhenFolded": [
            "0-0",
            "3-3"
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
          "diagnostics": []
        },
        "request, script": {
          "highlights": {
            "wordHighlightText": 0,
            "wordHighlight": 1,
            "wordHighlightStrong": 1
          },
          "symbols": [],
          "visibleLinesWhenFolded": [
            "0-0",
            "3-3"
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
          "diagnostics": []
        }
      }
    }
    ```


## a5-yaml-other-providers (assumption 5): Another extension provides formatting, symbols and highlights for Yaml

- PASS [control] after the registration, the script of the request is handled by Typescript
- **FAIL** [claim] plain Yaml: same highlights of occurrences

    ```json
    {
      "before": {
        "wordHighlightText": 0,
        "wordHighlight": 0,
        "wordHighlightStrong": 1
      },
      "after": {
        "wordHighlightText": 0,
        "wordHighlight": 0,
        "wordHighlightStrong": 0
      }
    }
    ```

- **FAIL** [claim] request, Yaml part: same highlights of occurrences

    ```json
    {
      "before": {
        "wordHighlightText": 0,
        "wordHighlight": 0,
        "wordHighlightStrong": 1
      },
      "after": {
        "wordHighlightText": 0,
        "wordHighlight": 0,
        "wordHighlightStrong": 0
      }
    }
    ```

- INFO [info] request, script: same highlights of occurrences

    ```json
    {
      "before": {
        "wordHighlightText": 0,
        "wordHighlight": 0,
        "wordHighlightStrong": 0
      },
      "after": {
        "wordHighlightText": 0,
        "wordHighlight": 1,
        "wordHighlightStrong": 1
      }
    }
    ```

- PASS [claim] plain Yaml: same outline symbols
- **FAIL** [claim] request, Yaml part: same outline symbols

    ```json
    {
      "before": [
        "stand-in symbol"
      ],
      "after": [
        "stand-in symbol",
        "alpha",
        "test(\"status\") callback"
      ]
    }
    ```

- **FAIL** [claim] request, script: same outline symbols

    ```json
    {
      "before": [
        "stand-in symbol"
      ],
      "after": [
        "stand-in symbol",
        "alpha",
        "test(\"status\") callback"
      ]
    }
    ```

- **FAIL** [claim] plain Yaml: same behavior of "Format Document" (incl. prompts)

    ```json
    {
      "before": {
        "quickPick": [],
        "prompt": [],
        "messageInEditor": [],
        "changedText": true
      },
      "after": {
        "quickPick": [
          "Select a default formatter for 'YAML' files"
        ],
        "prompt": [
          "2 Results TypeScript 7TypeScriptTeam.native-preview bruno-mapper-spikespike.bruno-mapper-spike"
        ],
        "messageInEditor": [],
        "changedText": false
      }
    }
    ```

- **FAIL** [claim] request, Yaml part: same behavior of "Format Document" (incl. prompts)

    ```json
    {
      "before": {
        "quickPick": [],
        "prompt": [],
        "messageInEditor": [],
        "changedText": true
      },
      "after": {
        "quickPick": [
          "Select a default formatter for 'YAML' files"
        ],
        "prompt": [
          "2 Results TypeScript 7TypeScriptTeam.native-preview bruno-mapper-spikespike.bruno-mapper-spike"
        ],
        "messageInEditor": [],
        "changedText": false
      }
    }
    ```

- **FAIL** [claim] request, script: same behavior of "Format Document" (incl. prompts)

    ```json
    {
      "before": {
        "quickPick": [],
        "prompt": [],
        "messageInEditor": [],
        "changedText": true
      },
      "after": {
        "quickPick": [
          "Select a default formatter for 'YAML' files"
        ],
        "prompt": [
          "2 Results TypeScript 7TypeScriptTeam.native-preview bruno-mapper-spikespike.bruno-mapper-spike"
        ],
        "messageInEditor": [],
        "changedText": false
      }
    }
    ```

- **FAIL** [claim] plain Yaml: same folding

    ```json
    {
      "before": [
        "0-0",
        "3-3"
      ],
      "after": [
        "0-6"
      ]
    }
    ```

- **FAIL** [claim] request, Yaml part: same folding

    ```json
    {
      "before": [
        "0-0",
        "3-3"
      ],
      "after": [
        "0-6"
      ]
    }
    ```

- **FAIL** [claim] request, script: same folding

    ```json
    {
      "before": [
        "0-0",
        "3-3"
      ],
      "after": [
        "0-6"
      ]
    }
    ```

- PASS [claim] plain Yaml: same suggestions
- PASS [claim] request, Yaml part: same suggestions
- **FAIL** [claim] request, script: same suggestions

    ```json
    {
      "before": [],
      "after": [
        "alpha const alpha: 1",
        "addEventListener",
        "alert",
        "as",
        "async",
        "atob",
        "await",
        "AbortController"
      ]
    }
    ```

- **FAIL** [claim] plain Yaml: same behavior of "Format on Save"

    ```json
    {
      "before": {
        "formatted": true,
        "quickPick": [],
        "notifications": []
      },
      "after": {
        "formatted": false,
        "quickPick": [],
        "notifications": [
          "There are multiple formatters for 'YAML' files. One of them should be configured as default formatter."
        ]
      }
    }
    ```

- **FAIL** [claim] request, Yaml part: same behavior of "Format on Save"

    ```json
    {
      "before": {
        "formatted": true,
        "quickPick": [],
        "notifications": []
      },
      "after": {
        "formatted": false,
        "quickPick": [],
        "notifications": [
          "There are multiple formatters for 'YAML' files. One of them should be configured as default formatter."
        ]
      }
    }
    ```

- **FAIL** [claim] request, script: same behavior of "Format on Save"

    ```json
    {
      "before": {
        "formatted": true,
        "quickPick": [],
        "notifications": []
      },
      "after": {
        "formatted": false,
        "quickPick": [],
        "notifications": [
          "There are multiple formatters for 'YAML' files. One of them should be configured as default formatter."
        ]
      }
    }
    ```

- PASS [claim] plain Yaml: same "Expand Selection"
- PASS [claim] request, Yaml part: same "Expand Selection"
- INFO [info] request, script: same "Expand Selection"

    ```json
    {
      "before": [
        "9:10-9:15",
        "9:10-9:26",
        "9:0-9:26"
      ],
      "after": [
        "9:10-9:15",
        "9:10-9:23",
        "9:10-9:25"
      ]
    }
    ```

- PASS [claim] plain Yaml: same diagnostics
- PASS [claim] request, Yaml part: same diagnostics
- PASS [claim] request, script: same diagnostics
- PASS [claim] plain Yaml: with the middleware of the plan, the highlights are as before
- PASS [claim] request, Yaml part: with the middleware of the plan, the highlights are as before
- INFO [info] request, script: with the middleware of the plan, the highlights are as before

    ```json
    {
      "before": {
        "wordHighlightText": 0,
        "wordHighlight": 0,
        "wordHighlightStrong": 0
      },
      "after": {
        "wordHighlightText": 0,
        "wordHighlight": 1,
        "wordHighlightStrong": 1
      }
    }
    ```

- PASS [claim] plain Yaml: with all workarounds, `highlights` as before
- PASS [claim] request, Yaml part: with all workarounds, `highlights` as before
- INFO [info] request, script: with all workarounds, `highlights` as before

    ```json
    {
      "before": {
        "wordHighlightText": 0,
        "wordHighlight": 0,
        "wordHighlightStrong": 0
      },
      "after": {
        "wordHighlightText": 0,
        "wordHighlight": 1,
        "wordHighlightStrong": 1
      }
    }
    ```

- PASS [claim] plain Yaml: with all workarounds, `visibleLinesWhenFolded` as before
- PASS [claim] request, Yaml part: with all workarounds, `visibleLinesWhenFolded` as before
- PASS [claim] request, script: with all workarounds, `visibleLinesWhenFolded` as before
- PASS [claim] plain Yaml: with all workarounds, `symbols` as before
- PASS [claim] request, Yaml part: with all workarounds, `symbols` as before
- PASS [claim] request, script: with all workarounds, `symbols` as before
- INFO [info] responses of the server that the middleware received (number of entries)

    ```json
    [
      "textDocument/documentHighlight plain/config.yml: 0",
      "textDocument/documentHighlight collection/request.yml: 0",
      "textDocument/documentHighlight collection/request.yml: 2",
      "textDocument/foldingRange collection/request.yml: 0",
      "textDocument/foldingRange plain/config.yml: 0"
    ]
    ```

- PASS [claim] plain Yaml: with a configured default formatter, `formatting` as before
- PASS [claim] request, Yaml part: with a configured default formatter, `formatting` as before
- PASS [claim] request, script: with a configured default formatter, `formatting` as before
- PASS [claim] plain Yaml: with a configured default formatter, `formatOnSave` as before
- PASS [claim] request, Yaml part: with a configured default formatter, `formatOnSave` as before
- PASS [claim] request, script: with a configured default formatter, `formatOnSave` as before
- INFO [info] all observations

    ```json
    {
      "before": {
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
            "0-0",
            "3-3"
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
          "diagnostics": []
        },
        "request, Yaml part": {
          "highlights": {
            "wordHighlightText": 0,
            "wordHighlight": 0,
            "wordHighlightStrong": 1
          },
          "symbols": [
            "stand-in symbol"
          ],
          "visibleLinesWhenFolded": [
            "0-0",
            "3-3"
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
          "diagnostics": []
        },
        "request, script": {
          "highlights": {
            "wordHighlightText": 0,
            "wordHighlight": 0,
            "wordHighlightStrong": 0
          },
          "symbols": [
            "stand-in symbol"
          ],
          "visibleLinesWhenFolded": [
            "0-0",
            "3-3"
          ],
          "selections": [
            "9:10-9:15",
            "9:10-9:26",
            "9:0-9:26"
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
          "diagnostics": []
        }
      },
      "registered": {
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
              "2 Results TypeScript 7TypeScriptTeam.native-preview bruno-mapper-spikespike.bruno-mapper-spike"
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
          "diagnostics": []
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
              "2 Results TypeScript 7TypeScriptTeam.native-preview bruno-mapper-spikespike.bruno-mapper-spike"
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
          "diagnostics": []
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
              "2 Results TypeScript 7TypeScriptTeam.native-preview bruno-mapper-spikespike.bruno-mapper-spike"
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
          "diagnostics": []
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
              "2 Results TypeScript 7TypeScriptTeam.native-preview bruno-mapper-spikespike.bruno-mapper-spike"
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
          "diagnostics": []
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
              "2 Results TypeScript 7TypeScriptTeam.native-preview bruno-mapper-spikespike.bruno-mapper-spike"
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
          "diagnostics": []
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
              "2 Results TypeScript 7TypeScriptTeam.native-preview bruno-mapper-spikespike.bruno-mapper-spike"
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
          "diagnostics": []
        }
      },
      "withWorkarounds": {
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
            "0-0",
            "3-3"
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
              "2 Results TypeScript 7TypeScriptTeam.native-preview bruno-mapper-spikespike.bruno-mapper-spike"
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
          "diagnostics": []
        },
        "request, Yaml part": {
          "highlights": {
            "wordHighlightText": 0,
            "wordHighlight": 0,
            "wordHighlightStrong": 1
          },
          "symbols": [
            "stand-in symbol"
          ],
          "visibleLinesWhenFolded": [
            "0-0",
            "3-3"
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
              "2 Results TypeScript 7TypeScriptTeam.native-preview bruno-mapper-spikespike.bruno-mapper-spike"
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
          "diagnostics": []
        },
        "request, script": {
          "highlights": {
            "wordHighlightText": 0,
            "wordHighlight": 1,
            "wordHighlightStrong": 1
          },
          "symbols": [
            "stand-in symbol"
          ],
          "visibleLinesWhenFolded": [
            "0-0",
            "3-3"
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
              "2 Results TypeScript 7TypeScriptTeam.native-preview bruno-mapper-spikespike.bruno-mapper-spike"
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
          "diagnostics": []
        }
      }
    }
    ```


## a5-bru-folding (assumption 5): Folding in a `.bru` file

- INFO [info] visible lines after folding everything, before and after the registration

    ```json
    {
      "before": [
        "0-0",
        "2-4",
        "6-7"
      ],
      "after": [
        "0-6"
      ]
    }
    ```

