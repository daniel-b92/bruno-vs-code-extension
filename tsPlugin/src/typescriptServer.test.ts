/**
 * @jest-environment ./src/_testingUtils/builtPluginEnvironment.ts
 */
import { describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync } from "fs";
import { tmpdir } from "os";
import { dirname, join, resolve } from "path";
import * as ts from "typescript/lib/tsserverlibrary";
// Imported from the files directly, since the index also exports utilities that need more transforms than configured for this project.
import { waitUntil } from "../../shared/_testingUtils/waitUntil";
import {
    removalOptionsForTemporaryDirectories,
    writeFilesSync,
} from "../../shared/_testingUtils/temporaryDirectoryUtils";
import initFromSources from "./index";
import { isPathWithinFolder } from "./pathComparison";

// Set by the test environment, see the docblock at the top of this file.
const init =
    process.env.TEST_TS_PLUGIN_BUNDLE == "true"
        ? (globalThis as unknown as { builtPlugin: typeof initFromSources })
              .builtPlugin
        : initFromSources;

const waitTimeoutInMs = 10_000;
// Must exceed the timeout for waiting, so that its error message is shown instead of the generic Jest timeout.
const asyncTestTimeoutInMs = waitTimeoutInMs + 5_000;

/**
 * Unlike the other tests (which use a language service with a mocked host), these tests use the project service of the Typescript server
 * with the real file system and real file watchers, like VS Code does. By default, the plugin is loaded from the sources, so no build is needed.
 * With `npm run test-ts-plugin-bundle`, the built bundle is loaded instead, which is what the Typescript server does in production.
 */
describe("plugin within the Typescript server", () => {
    let server: TypescriptServer;

    beforeEach(() => {
        server = new TypescriptServer();
    });

    afterEach(() => {
        server.dispose();
    });

    it("provides the runtime types and diagnostics for code blocks in bru files", () => {
        server.writeFiles({
            "collection/bruno.json": '{ "type": "collection" }',
            "collection/request.bru": `meta {
  name: request
}

script:pre-request {
  valeu;
  res.status;
  bru.getEnvVar("a");
}

tests {
  res.status;
}
`,
        });
        server.configurePlugin({});
        server.open("collection/request.bru");

        expect(server.getDiagnostics("collection/request.bru")).toEqual([
            // Cannot find name 'valeu'.
            { code: 2_304, text: "valeu" },
            // 'res' is possibly 'undefined'.
            { code: 18_048, text: "res" },
        ]);
        expect(server.getHover("collection/request.bru", "bru.")).toContain(
            "getEnvVar",
        );
    });

    it("resolves the types for `expect` from the `node_modules` of the collection", () => {
        server.writeFiles({
            "collection/bruno.json": '{ "type": "collection" }',
            "collection/request.bru": `tests {
  expect(1).to.equal(1);
}
`,
        });
        server.linkPackageFromRepository("collection", "@types/chai");
        server.configurePlugin({});
        server.open("collection/request.bru");

        expect(server.getDiagnostics("collection/request.bru")).toEqual([]);
        expect(server.getHover("collection/request.bru", "expect(")).toContain(
            "Chai",
        );
    });

    it("resolves imports in bru files relative to the root folder of the collection", () => {
        server.writeFiles({
            "collection/bruno.json": '{ "type": "collection" }',
            "collection/lib/helper.js": "module.exports = { helper: () => 1 };",
            "collection/requests/request.bru": `script:pre-request {
  const lib = require("./lib/helper");
  lib.missing();
}
`,
        });
        server.configurePlugin({});
        server.open("collection/requests/request.bru");

        expect(
            server.getDiagnostics("collection/requests/request.bru"),
        ).toEqual([
            // Property 'missing' does not exist on type '{ helper: () => number; }'.
            { code: 2_339, text: "missing" },
        ]);
    });

    it("provides the runtime types for scripts in Yaml collections", () => {
        server.writeFiles({
            "collection/opencollection.yml": "opencollection: 1.0.0\n",
            "collection/request.yml": `info:
  name: request
runtime:
  scripts:
    - type: before-request
      code: |-
        valeu;
        bru.missing();
`,
        });
        server.configurePlugin({});
        server.open("collection/request.yml");

        expect(server.getDiagnostics("collection/request.yml")).toEqual([
            { code: 2_304, text: "valeu" },
            // Property 'missing' does not exist on the type of 'bru'.
            { code: 2_339, text: "missing" },
        ]);
    });

    it(
        "highlights words in Yaml files of other projects without affecting their diagnostics",
        async () => {
            const file = "first/config.yml";
            const fileOfOtherProject = "second/config.yml";
            server.writeFiles({
                "first/tsconfig.json": JSON.stringify({
                    compilerOptions: { allowJs: true },
                }),
                [file]: "name: alpha\n",
                [fileOfOtherProject]: "a: 1\nother: alpha\n",
            });
            server.configurePlugin({ collectionFormats: ["yaml"] });
            server.open(file);
            server.open(fileOfOtherProject);

            // The extensions for collection files are registered with a delay, which reloads the projects.
            await waitUntil(
                () =>
                    server.getConfigFileOfProject(file) ==
                    server.getPath("first/tsconfig.json"),
                waitTimeoutInMs,
            );
            expect(
                server.getHighlights(file, "alpha", [file, fileOfOtherProject]),
            ).toEqual([
                { file, lines: [1] },
                { file: fileOfOtherProject, lines: [2] },
            ]);
            expect(server.getDiagnostics(fileOfOtherProject)).toEqual([]);
        },
        asyncTestTimeoutInMs,
    );

    describe("additional context roots", () => {
        const files = {
            "collection/bruno.json": '{ "type": "collection" }',
            "shared/script.js": "// @ts-check\nbru.missing();\n",
        };

        it("uses the roots that are configured before the project is created", () => {
            server.writeFiles(files);
            server.configurePlugin({
                additionalContextRoots: [server.getPath("shared")],
            });
            server.open("shared/script.js");

            expect(server.getDiagnostics("shared/script.js")).toEqual([
                { code: 2_339, text: "missing" },
            ]);
        });

        it("applies changes of the roots to projects that already exist", () => {
            server.writeFiles(files);
            server.configurePlugin({});
            server.open("shared/script.js");

            expect(server.getDiagnostics("shared/script.js")).toEqual([
                // Cannot find name 'bru'.
                { code: 2_304, text: "bru" },
            ]);

            server.configurePlugin({
                additionalContextRoots: [server.getPath("shared")],
            });

            expect(server.getDiagnostics("shared/script.js")).toEqual([
                { code: 2_339, text: "missing" },
            ]);
        });
    });

    it(
        "detects a collection whose root file is created after the request file has been opened",
        async () => {
            const requestFile = "collection/request.bru";
            server.writeFiles({
                [requestFile]: "script:pre-request {\n  bru.missing();\n}\n",
            });
            server.configurePlugin({});
            server.open(requestFile);

            expect(server.getDiagnostics(requestFile)).toEqual([]);

            await server.waitUntilChangesAreReported();
            server.writeFiles({
                "collection/bruno.json": '{ "type": "other" }',
            });
            server.writeFiles({
                "collection/bruno.json": '{ "type": "collection" }',
            });

            await waitUntil(
                () => server.getDiagnostics(requestFile).length > 0,
                waitTimeoutInMs,
            );
            expect(server.getDiagnostics(requestFile)).toEqual([
                { code: 2_339, text: "missing" },
            ]);
        },
        // Waits for the watcher and for the collection.
        2 * waitTimeoutInMs + 5_000,
    );

    it(
        "detects a collection whose root file is created together with a new folder",
        async () => {
            const requestFile = "collection/request.bru";
            server.writeFiles({
                [requestFile]: "script:pre-request {\n  bru.missing();\n}\n",
            });
            server.configurePlugin({});
            server.open(requestFile);

            expect(server.getDiagnostics(requestFile)).toEqual([]);

            await server.waitUntilChangesAreReported();
            // On Linux, the Typescript server only reports the watched directory in this case, instead of the root file.
            server.writeFiles({
                "collection/folder/notes.txt": "",
                "collection/bruno.json": '{ "type": "collection" }',
            });

            await waitUntil(
                () => server.getDiagnostics(requestFile).length > 0,
                waitTimeoutInMs,
            );
            expect(server.getDiagnostics(requestFile)).toEqual([
                { code: 2_339, text: "missing" },
            ]);
        },
        // Waits for the watcher and for the collection.
        2 * waitTimeoutInMs + 5_000,
    );

    it(
        "detects content changes of a root file that has been deleted and created again",
        async () => {
            const requestFile = "collection/request.bru";
            const rootFile = "collection/bruno.json";
            const validRootFileContent = '{ "type": "collection" }';
            const waitForCollection = (isExpected: boolean) =>
                waitUntil(
                    () =>
                        server.getDiagnostics(requestFile).length > 0 ==
                        isExpected,
                    waitTimeoutInMs,
                );
            server.writeFiles({
                [rootFile]: validRootFileContent,
                [requestFile]: "script:pre-request {\n  bru.missing();\n}\n",
            });
            server.configurePlugin({});
            server.open(requestFile);
            await waitForCollection(true);

            await server.waitUntilChangesAreReported();
            server.deleteFile(rootFile);
            await waitForCollection(false);

            server.writeFiles({ [rootFile]: validRootFileContent });
            await waitForCollection(true);

            // Only the watcher for the file itself reports changes of the content.
            server.writeFiles({ [rootFile]: '{ "type": "other" }' });
            await waitForCollection(false);
        },
        // Waits for the watcher and for several changes one after another.
        5 * waitTimeoutInMs + 5_000,
    );

    it(
        "adds collection files to a configured project that allows Javascript",
        async () => {
            const requestFile = "collection/request.bru";
            server.writeFiles({
                "collection/bruno.json": '{ "type": "collection" }',
                "collection/tsconfig.json": JSON.stringify({
                    compilerOptions: {
                        allowJs: true,
                        checkJs: true,
                        strict: true,
                    },
                }),
                [requestFile]: `script:pre-request {
  /** @type {string} */
  const name = null;
}
`,
            });
            // The plugin only registers the file extension, if collections with the corresponding format exist.
            server.configurePlugin({ collectionFormats: ["bru"] });
            server.open(requestFile);

            // The extensions for collection files are registered with a delay, which reloads the projects.
            await waitUntil(
                () =>
                    server.getConfigFileOfProject(requestFile) ==
                    server.getPath("collection/tsconfig.json"),
                waitTimeoutInMs,
            );
            expect(server.getDiagnostics(requestFile)).toEqual([
                // Type 'null' is not assignable to type 'string' (only reported with `strict`).
                { code: 2_322, text: "name" },
            ]);
        },
        asyncTestTimeoutInMs,
    );

    describe("renaming imported names across projects", () => {
        const files = {
            "lib/lib.ts": "export const foo = 1;\n",
            "a/tsconfig.json": JSON.stringify({ compilerOptions: {} }),
            "a/index.ts":
                'import { foo as bar } from "../lib/lib";\nexport const a = bar;\n',
            "b/tsconfig.json": JSON.stringify({ compilerOptions: {} }),
            "b/index.ts":
                'import { foo } from "../lib/lib";\nexport const b = foo;\n',
        };

        it("only renames the aliased import within its own project", () => {
            server.writeFiles(files);
            server.configurePlugin({});
            server.open("a/index.ts");
            server.open("b/index.ts");

            const renameLocations = server.rename("a/index.ts", "as bar");

            expect(renameLocations.map(({ file }) => file).sort()).toEqual([
                "a/index.ts",
                "a/index.ts",
            ]);
        });

        it("only renames the unaliased import within its own project", () => {
            server.writeFiles({
                ...files,
                "a/index.ts":
                    'import { foo } from "../lib/lib";\nexport const a = foo;\n',
            });
            server.configurePlugin({});
            server.open("a/index.ts");
            server.open("b/index.ts");

            // Without `providePrefixAndSuffixTextForRename`, TS renames the export in `lib/lib.ts`
            // (part of project `a`), but must not touch project `b`.
            const renameLocations = server.rename("a/index.ts", "{ foo");

            expect(renameLocations.map(({ file }) => file).sort()).toEqual([
                "a/index.ts",
                "a/index.ts",
                "lib/lib.ts",
            ]);
        });

        it("only renames the unaliased import as an alias when providePrefixAndSuffixTextForRename is enabled", () => {
            server.writeFiles({
                ...files,
                "a/index.ts":
                    'import { foo } from "../lib/lib";\nexport const a = foo;\n',
            });
            server.configurePlugin({});
            server.configurePreferences({
                providePrefixAndSuffixTextForRename: true,
            });
            server.open("a/index.ts");
            server.open("b/index.ts");

            const renameLocations = server.rename("a/index.ts", "{ foo");

            expect(renameLocations.map(({ file }) => file).sort()).toEqual([
                "a/index.ts",
                "a/index.ts",
            ]);
            // The import becomes `import { foo as newName }`.
            expect(renameLocations.map(({ loc }) => loc.prefixText)).toContain(
                "foo as ",
            );
        });
    });
});

interface Diagnostic {
    code: number;
    text: string;
}

class TypescriptServer {
    private readonly folder = realpathSync(
        mkdtempSync(join(tmpdir(), "bruno-ts-plugin-")),
    );
    private readonly watchers: ts.FileWatcher[] = [];
    private readonly pathsReportedForFolder = new Set<string>();
    private readonly timeouts = new Set<NodeJS.Timeout>();
    private readonly session: ts.server.Session;
    private seq = 0;

    constructor() {
        const trackWatcher = (watcher: ts.FileWatcher) => {
            let isClosed = false;
            const closeOnce = {
                close: () => {
                    if (!isClosed) {
                        isClosed = true;
                        watcher.close();
                    }
                },
            };
            this.watchers.push(closeOnce);
            return closeOnce;
        };
        const host: ts.server.ServerHost = {
            ...ts.sys,
            watchFile: (...args) => trackWatcher(ts.sys.watchFile!(...args)),
            // The Typescript server watches the `node_modules` that contain its own lib files. On Linux, this creates a watcher for each of
            // their (thousands of) folders. Closing them after each test can exceed the limit for queued file system events (16384 by default),
            // so that events for the test folder get lost.
            watchDirectory: (directory, callback, recursive, ...args) =>
                isPathWithinFolder(
                    directory,
                    nodeModulesOfRepository,
                    ts.sys.useCaseSensitiveFileNames,
                )
                    ? { close: () => {} }
                    : trackWatcher(
                          ts.sys.watchDirectory!(
                              directory,
                              (changedPath) => {
                                  // The plugin watches the whole project directory recursively.
                                  if (
                                      recursive &&
                                      directory == this.getPath("")
                                  ) {
                                      this.pathsReportedForFolder.add(
                                          ts.server.toNormalizedPath(
                                              changedPath,
                                          ),
                                      );
                                  }
                                  callback(changedPath);
                              },
                              recursive,
                              ...args,
                          ),
                      ),
            // The responses of the session are not needed.
            write: () => {},
            // The plugin defers some work. Pending timeouts must not run after the test has finished.
            setTimeout: (callback, ms, ...args) => {
                const timeout = setTimeout(() => {
                    this.timeouts.delete(timeout);
                    callback(...args);
                }, ms);
                this.timeouts.add(timeout);
                return timeout;
            },
            clearTimeout: (timeout) => {
                this.timeouts.delete(timeout);
                clearTimeout(timeout);
            },
            setImmediate,
            clearImmediate,
            require: (_initialPath, moduleName) =>
                moduleName == pluginName
                    ? { module: init, error: undefined }
                    : {
                          module: undefined,
                          error: { message: `Unknown plugin '${moduleName}'` },
                      },
        };

        this.session = new ts.server.Session({
            host,
            cancellationToken: ts.server.nullCancellationToken,
            useSingleInferredProject: false,
            // Like VS Code does.
            useInferredProjectPerProjectRoot: true,
            byteLength: Buffer.byteLength,
            hrtime: process.hrtime,
            logger: createLogger(),
            canUseEvents: false,
            globalPlugins: [pluginName],
            // Avoid waiting for the throttled updates of the projects after file changes.
            throttleWaitMilliseconds: 0,
        });
    }

    getPath(relativePath: string) {
        return ts.server.toNormalizedPath(join(this.folder, relativePath));
    }

    writeFiles(files: Record<string, string>) {
        writeFilesSync(this.folder, files);
    }

    /**
     * Watchers may need some time until they report changes (e.g. on macOS), and earlier changes are lost.
     * So this creates files that are irrelevant for the plugin, until one of them is reported.
     */
    async waitUntilChangesAreReported() {
        // Must exceed the time for which the Typescript server collects changes on Linux (1 s), since every change restarts it.
        const creationIntervalInMs = 2_000;
        const createdFiles: string[] = [];
        let lastCreation = 0;

        await waitUntil(
            () => {
                if (
                    createdFiles.some((file) =>
                        this.pathsReportedForFolder.has(this.getPath(file)),
                    )
                ) {
                    return true;
                }

                if (Date.now() - lastCreation > creationIntervalInMs) {
                    const file = `watcher-check-${createdFiles.length}.txt`;
                    this.writeFiles({ [file]: "" });
                    createdFiles.push(file);
                    lastCreation = Date.now();
                }

                return false;
            },
            waitTimeoutInMs,
            undefined,
            "changes in the test folder are reported",
        );
    }

    deleteFile(relativePath: string) {
        rmSync(this.getPath(relativePath));
    }

    /**
     * Installing packages in the test folder would take too long, so the package of the repository is linked instead.
     */
    linkPackageFromRepository(folder: string, packageName: string) {
        const target = join(this.folder, folder, "node_modules", packageName);
        mkdirSync(dirname(target), { recursive: true });
        // Junctions do not need extra permissions on Windows.
        symlinkSync(
            join(nodeModulesOfRepository, packageName),
            target,
            "junction",
        );
    }

    configurePlugin(configuration: object) {
        this.execute(ts.server.protocol.CommandTypes.ConfigurePlugin, {
            pluginName,
            configuration,
        });
    }

    configurePreferences(preferences: ts.server.protocol.UserPreferences) {
        this.execute(ts.server.protocol.CommandTypes.Configure, {
            preferences,
        });
    }

    open(relativePath: string) {
        this.execute(ts.server.protocol.CommandTypes.Open, {
            file: this.getPath(relativePath),
            projectRootPath: this.folder,
        });
    }

    getDiagnostics(relativePath: string): Diagnostic[] {
        const file = this.getPath(relativePath);
        const content = ts.sys.readFile(file) ?? "";

        return [
            ts.server.protocol.CommandTypes.SyntacticDiagnosticsSync,
            ts.server.protocol.CommandTypes.SemanticDiagnosticsSync,
        ].flatMap((command) =>
            (
                this.execute(command, {
                    file,
                    includeLinePosition: true,
                }) as ts.server.protocol.DiagnosticWithLinePosition[]
            ).map(({ code, start, length }) => ({
                code,
                text: content.substring(start, start + length),
            })),
        );
    }

    /**
     * Returns the hover for the position at the end of the given text.
     */
    getHover(relativePath: string, textBeforePosition: string) {
        const response = this.execute(
            ts.server.protocol.CommandTypes.Quickinfo,
            this.getLocationAtEndOfText(relativePath, textBeforePosition),
        ) as ts.server.protocol.QuickInfoResponseBody | undefined;

        return response?.displayString ?? "";
    }

    /**
     * Returns the highlighted lines (starting with 1) for the position at the end of the given text.
     */
    getHighlights(
        relativePath: string,
        textBeforePosition: string,
        filesToSearch: string[],
    ) {
        const highlights = this.execute(
            ts.server.protocol.CommandTypes.DocumentHighlights,
            {
                ...this.getLocationAtEndOfText(
                    relativePath,
                    textBeforePosition,
                ),
                filesToSearch: filesToSearch.map((file) => this.getPath(file)),
            },
        ) as ts.server.protocol.DocumentHighlightsItem[];

        return highlights.map(({ file, highlightSpans }) => ({
            file: filesToSearch.find((path) => this.getPath(path) == file),
            lines: highlightSpans.map(({ start }) => start.line),
        }));
    }

    getConfigFileOfProject(relativePath: string) {
        const response = this.execute(
            ts.server.protocol.CommandTypes.ProjectInfo,
            { file: this.getPath(relativePath), needFileNameList: false },
        ) as ts.server.protocol.ProjectInfo;

        return response.configFileName;
    }

    /**
     * Returns the files and spans that would be changed when renaming the symbol at the end of the given text.
     */
    rename(relativePath: string, textBeforePosition: string) {
        const response = this.execute(ts.server.protocol.CommandTypes.Rename, {
            ...this.getLocationAtEndOfText(relativePath, textBeforePosition),
            findInComments: false,
            findInStrings: false,
        }) as ts.server.protocol.RenameResponseBody | undefined;

        const toRelative = (file: string) =>
            ts.server
                .toNormalizedPath(file)
                .slice(ts.server.toNormalizedPath(this.folder).length + 1);

        return (
            response?.locs.flatMap(({ file, locs }) =>
                locs.map((loc) => ({ file: toRelative(file), loc })),
            ) ?? []
        );
    }

    dispose() {
        this.timeouts.forEach((timeout) => clearTimeout(timeout));
        this.timeouts.clear();
        this.watchers.forEach((watcher) => watcher.close());
        rmSync(this.folder, removalOptionsForTemporaryDirectories);
    }

    private getLocationAtEndOfText(relativePath: string, text: string) {
        const file = this.getPath(relativePath);
        const index = (ts.sys.readFile(file) ?? "").indexOf(text);

        if (index < 0) {
            throw new Error(`Text '${text}' not found.`);
        }

        return { file, position: index + text.length - 1 };
    }

    private execute(command: string, args: object) {
        const { response } = this.session.executeCommand({
            seq: ++this.seq,
            type: "request",
            command,
            arguments: args,
        });

        return response;
    }
}

const pluginName = "typescript-for-bruno";
const nodeModulesOfRepository = ts.server.toNormalizedPath(
    resolve(__dirname, "../../node_modules"),
);

function createLogger(): ts.server.Logger {
    return {
        close: () => {},
        hasLevel: () => false,
        loggingEnabled: () => false,
        perftrc: () => {},
        info: () => {},
        startGroup: () => {},
        endGroup: () => {},
        msg: () => {},
        getLogFileName: () => undefined,
    };
}
