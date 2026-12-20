## About the package

This directory provides an `npm` package for a Typescript language service plugin, that allows the Typescript server to handle code blocks from `Bruno` files just like real Javascript code. `Bruno` is an open source API client, see [online docs](https://docs.usebruno.com/) for more infos.

**Disclaimer: All Bruno names, brands, trademarks, service marks and logos are the property of Bruno.**

The plugin does not ship its own copy of Typescript. It uses the module that the Typescript server passes when initializing it, so it always works with the same Typescript version as the server. `typescript` is only a dev dependency of this package (for the types and the tests).

## Main Features

The code blocks are analyzed as follows:

- Only the code blocks of `.bru` files (and the scripts of Yaml collection files) are seen by the Typescript server. All other content is replaced by spaces, so that positions in the file stay the same.
- Each code block of a `.bru` file is wrapped in an `async` arrow function by overwriting the characters in front of the opening bracket. This makes `await` and `return` available at the top level and scopes declarations per block. If the block is preceded by too little content, a plain block is used instead.
- Hovers, completions and signature help are only provided within code blocks. Completions that would insert an `import` or `require` statement are not offered in `.bru` files, since they would be inserted outside of the code blocks.
- `.bru` and `.yml` files are added to configured projects like Javascript files, so the compiler options of a `tsconfig.json` / `jsconfig.json` in the collection apply to them (only if it allows Javascript files via `allowJs`).
- The objects that `Bruno` provides at runtime (`bru`, `req`, `res`, `test`, `expect`) are declared in a virtual file in the root folder of each collection. `chai` and `mocha` are resolved from the `node_modules` of the collection.
    - The declarations are global for the whole project. So they are also visible to files outside of collections that are part of the same project (e.g. a `jsconfig.json` or `tsconfig.json` with `allowJs` in a parent folder of the collection). In particular, `expect` and `test` replace the globals of other test frameworks like `jest`. A separate `jsconfig.json` / `tsconfig.json` in the collection root folder avoids this. Results that point to the virtual file (e.g. definitions) and the declarations used for wrapping code blocks are hidden in all files.
    - If a project contains several collections, the types of `chai` and `mocha` are taken from the collection that comes first.

## Build

The plugin is bundled into a single file `out/index.js` with `webpack` (`npm run compile`, or `npm run compile-ts-plugin` in the base folder). The bundle also contains the parts of the [shared](../shared) folder of the extension that the plugin imports via `@global_shared` (e.g. for finding the code blocks of `.bru` files and the scripts of Yaml files), so the plugin parses the files exactly like the extension does. Only `yaml` is not part of the bundle, since it is installed as a dependency of the package. The plugin must only import code from `shared` that works synchronously within the Typescript server. Code that is not used (e.g. the file watchers) is removed from the bundle. The build fails if the bundle contains unexpected sources (e.g. Node modules for file system access, other packages than `acorn` or files from `shared/fileSystemCache`). The allowed sources are defined in `bundleContentRules` in [webpack.config.js](./webpack.config.js).

## Debugging

For using the local TS plugin within the VS Code extension, please follow these steps:

- Replace the `name` in the base [package.json](../package.json) for the `typescriptServerPlugins` contribution field with the name `typescript-for-bruno`.
- Use the launch configuration `Run Extension With local TS plugin` for launching the extension (it builds the plugin via `npm run compileWithLocalTsPlugin`)

## Configuration

Collection files are only added to configured projects, if the plugin is configured with the formats of the collections in the workspace (e.g. `{ "collectionFormats": ["bru", "yaml"] }` via the `configurePlugin` function of the API of the VS Code Typescript extension).

Javascript files within the additional context roots of a collection (`scripts.additionalContextRoots` in `bruno.json`) can also use the objects that `Bruno` provides at runtime. The plugin does not read the setting itself, so the absolute paths of these folders have to be passed with the configuration option `additionalContextRoots` (e.g. `{ "additionalContextRoots": ["/path/to/shared/scripts"] }`).
