// Runs one scenario with a driver (`tsc --lsp` or VS Code) and collects the results of its checks.
"use strict";

const fs = require("fs");
const path = require("path");
const { fileURLToPath } = require("url");
const { positionOf, canaryMessage } = require("./scenarios");

/**
 * @param {object} scenario
 * @param {object} workspace see `createWorkspace`
 * @param {object} driver provides `open`, `close`, `diagnostics`, `hover` and `definitions` for absolute paths.
 * It is also passed to the scenario, for the ones that only run in VS Code.
 * @param {string} logFile the log of the mapper
 */
async function runScenario(scenario, workspace, driver, logFile) {
    const checks = [];
    const relative = (file) =>
        path
            .relative(
                workspace.root,
                file.startsWith("file:") ? fileURLToPath(file) : file,
            )
            .split(path.sep)
            .join("/");

    const t = {
        relative,
        path: (relativePath) => workspace.path(relativePath),
        async open(relativePath) {
            const file = workspace.path(relativePath);
            await driver.open(file);

            return file;
        },
        close: (file, options) => driver.close(file, options),
        /**
         * Waits until the canary of the file is reported and returns the other errors.
         * A file that is never type checked therefore does not count as error-free.
         */
        async errorsOf(file) {
            const deadline = Date.now() + (driver.timeout ?? 15_000);

            for (;;) {
                const diagnostics = await driver.diagnostics(file);
                const isCanary = (d) => d.message === canaryMessage;

                if (diagnostics.some(isCanary)) {
                    return diagnostics.filter((d) => !isCanary(d));
                }

                if (Date.now() > deadline) {
                    return [
                        ...diagnostics,
                        {
                            line: -1,
                            code: "NOT_CHECKED",
                            message: "the file was not type checked",
                        },
                    ];
                }

                await new Promise((resolve) => setTimeout(resolve, 200));
            }
        },
        hover: (file, content, needle, offset = 1) =>
            driver.hover(file, positionOf(content, needle, offset)),
        definitions: (file, content, needle, offset = 1) =>
            driver.definitions(file, positionOf(content, needle, offset)),
        /** Checking every file is slow in VS Code, so only some files are checked there. */
        sample: (files) =>
            driver.sampleSize && files.length > driver.sampleSize
                ? Array.from(
                      { length: driver.sampleSize },
                      (_, i) =>
                          files[
                              Math.round(
                                  (i * (files.length - 1)) /
                                      (driver.sampleSize - 1),
                              )
                          ],
                  )
                : files,
        getCompilerOptions: () =>
            readLog(logFile).find((entry) => entry.method === "openProject")
                ?.params.compilerOptions,
        check(kind, description, passed, observed) {
            checks.push({ kind, description, passed, observed });
        },
    };

    try {
        await scenario.run(t, driver);
    } catch (e) {
        checks.push({
            kind: "claim",
            description: "the scenario runs without an exception",
            passed: false,
            observed: String(e.stack ?? e),
        });
    }

    const { id, assumption, title } = scenario;

    return { id, assumption, title, checks };
}

function readLog(logFile) {
    return fs.existsSync(logFile)
        ? fs
              .readFileSync(logFile, "utf8")
              .trim()
              .split("\n")
              .map((line) => JSON.parse(line))
        : [];
}

module.exports = { runScenario };
