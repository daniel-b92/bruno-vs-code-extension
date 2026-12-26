# Results: ts6 (linux)

- os: Linux 7.0.0-56-generic (linux-x64)
- node: v24.23.0
- vscode: 1.151.1
- typescript7Extension: not installed

## a6-no-entry (assumption 6): Without `contentMappers` (baseline)

- PASS [control] the `tsconfig.json` is applied to the `.js` file (`checkJs`)
- PASS [claim] no diagnostics in the `tsconfig.json`
- PASS [claim] the mapper is not started
- INFO [info] what the log of `tsserver` says

    ```json
    {
      "version": [
        "Version: 6.0.3"
      ],
      "contentMappers": [],
      "collectionFiles": []
    }
    ```


## a6-package-missing (assumption 6): Entry, package not installed

- PASS [control] the `tsconfig.json` is applied to the `.js` file (`checkJs`)
- PASS [claim] no diagnostics in the `tsconfig.json`
- PASS [claim] the mapper is not started
- PASS [claim] same diagnostics and hover as without the entry
- INFO [info] what the log of `tsserver` says

    ```json
    {
      "version": [
        "Version: 6.0.3"
      ],
      "contentMappers": [],
      "collectionFiles": []
    }
    ```


## a6-package-installed (assumption 6): Entry, package installed

- PASS [control] the `tsconfig.json` is applied to the `.js` file (`checkJs`)
- PASS [claim] no diagnostics in the `tsconfig.json`
- PASS [claim] the mapper is not started
- PASS [claim] same diagnostics and hover as without the entry
- INFO [info] what the log of `tsserver` says

    ```json
    {
      "version": [
        "Version: 6.0.3"
      ],
      "contentMappers": [],
      "collectionFiles": []
    }
    ```


## a6-control-unknown-option (assumption 6): Control: an unknown compiler option

- PASS [control] an error in the `tsconfig.json` would be reported
- INFO [info] what the log of `tsserver` says

    ```json
    {
      "version": [
        "Version: 6.0.3"
      ],
      "contentMappers": [],
      "collectionFiles": []
    }
    ```


## a6-plugin-no-entry (assumption 6): With the extension and its plugin, without `contentMappers` (baseline)

- PASS [control] the `tsconfig.json` is applied to the `.js` file (`checkJs`)
- PASS [claim] no diagnostics in the `tsconfig.json`
- PASS [claim] the mapper is not started
- PASS [control] the plugin provides the intellisense in the Bruno file
- INFO [info] what the log of `tsserver` says

    ```json
    {
      "version": [
        "Version: 6.0.3"
      ],
      "contentMappers": [],
      "collectionFiles": [
        "\"file\": \"<ws>/main.bru\",",
        "{\"seq\":0,\"type\":\"event\",\"event\":\"configFileDiag\",\"body\":{\"triggerFile\":\"<ws>/main.bru\",\"configFile\":\"<ws>/tsconfig.json\",\"diagnostics\":[]}}",
        "<ws>/main.bru",
        "main.bru"
      ]
    }
    ```


## a6-plugin-package-missing (assumption 6): With the plugin: entry, package not installed

- PASS [control] the `tsconfig.json` is applied to the `.js` file (`checkJs`)
- PASS [claim] no diagnostics in the `tsconfig.json`
- PASS [claim] the mapper is not started
- PASS [control] the plugin provides the intellisense in the Bruno file
- PASS [claim] same diagnostics and hover as without the entry
- INFO [info] what the log of `tsserver` says

    ```json
    {
      "version": [
        "Version: 6.0.3"
      ],
      "contentMappers": [],
      "collectionFiles": [
        "\"file\": \"<ws>/main.bru\",",
        "<ws>/main.bru",
        "main.bru",
        "\"file\": \"<ws>/main.bru\""
      ]
    }
    ```


## a6-plugin-package-installed (assumption 6): With the plugin: entry, package installed

- PASS [control] the `tsconfig.json` is applied to the `.js` file (`checkJs`)
- PASS [claim] no diagnostics in the `tsconfig.json`
- PASS [claim] the mapper is not started
- PASS [control] the plugin provides the intellisense in the Bruno file
- PASS [claim] same diagnostics and hover as without the entry
- INFO [info] what the log of `tsserver` says

    ```json
    {
      "version": [
        "Version: 6.0.3"
      ],
      "contentMappers": [],
      "collectionFiles": [
        "\"file\": \"<ws>/main.bru\",",
        "<ws>/main.bru",
        "main.bru",
        "\"file\": \"<ws>/main.bru\""
      ]
    }
    ```

