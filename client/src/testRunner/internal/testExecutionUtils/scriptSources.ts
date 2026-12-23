import { existsSync, readFileSync } from "fs";
import { dirname, extname, join, relative, resolve, sep } from "path";
import { stripVTControlCharacters } from "util";
import {
    BrunoFileType,
    CollectionFormat,
    doesFileNameMatchCollectionSettingsFile,
    doesFileNameMatchFolderSettingsFileName,
    findTestDefinitions,
    getCollectionSettingsFileName,
    getFileExtensionForFormat,
    getFolderSettingsFileName,
    getJsCodeBlocksFromFile,
    isPathEqualOrDescendant,
    JsCodeBlock,
    normalizePath,
    Position,
    RequestFileBlockName,
    ScriptType,
    TextDocumentHelper,
} from "@global_shared";

export interface ScriptSource {
    level: "collection" | "folder" | "request";
    /** Relative to the collection root directory, with `/` as separator. */
    relativePath: string;
    absolutePath: string;
    /** 1-based line number. Undefined, if it can't be determined. */
    line?: number;
}

/**
 * All paths of requests are relative to the collection root directory.
 * The methods return `undefined`, if the file with the script is not known for sure.
 */
export interface ScriptSourceFinder {
    /** The line of the source is the first one of the script. */
    findSourceOfScriptError(
        requestPath: string,
        errorMessage: string,
        scriptType: ScriptType,
    ): ScriptSource | undefined;
    /**
     * Only returns scripts of the collection and folders. The line of the source is the one of the test.
     */
    findSharedSourceOfTest(
        requestPath: string,
        testName: string,
        scriptType: ScriptType,
    ): ScriptSource | undefined;
}

export function createScriptSourceFinder(
    cliOutput: string,
    collectionRootDirectory: string,
): ScriptSourceFinder {
    const reportedErrors = getReportedErrors(cliOutput);
    const getBlocks = createScriptBlockProvider();

    const toSource = (
        absolutePath: string,
        level: ScriptSource["level"],
        line: number | undefined,
    ): ScriptSource => ({
        level,
        relativePath: relative(collectionRootDirectory, absolutePath)
            .split(sep)
            .join("/"),
        absolutePath,
        line,
    });

    return {
        /**
         * The JSON report of the CLI only contains the message of a script error. The file with the failed script is only part of the console output:
         *
         * ```
         * File: opencollection.yml
         *
         *   59 |        code: foo
         * > 60 |      - type: after-response
         *
         * ReferenceError: 'foo' is not defined
         * ```
         *
         * The marked line is not used, since the CLI is off by one for some scripts.
         */
        findSourceOfScriptError(requestPath, errorMessage, scriptType) {
            const requestFile = resolve(collectionRootDirectory, requestPath);

            // The output does not tell which request an error belongs to, so only the message and the location of the file can be used.
            const candidates = new Map(
                reportedErrors
                    .filter(({ errorText }) =>
                        hasMessage(errorText, errorMessage),
                    )
                    .flatMap(({ filePath }) => {
                        const absolutePath = resolve(
                            collectionRootDirectory,
                            filePath,
                        );
                        const level = getScriptLevel(
                            absolutePath,
                            requestFile,
                            collectionRootDirectory,
                        );

                        return level ? [[absolutePath, level] as const] : [];
                    }),
            );

            if (candidates.size != 1) {
                return undefined;
            }

            const [[absolutePath, level]] = candidates;

            if (!existsSync(absolutePath)) {
                return undefined;
            }

            const [block] = getBlocks(absolutePath, level, scriptType).blocks;

            return toSource(
                absolutePath,
                level,
                block ? block.contentRange.start.line + 1 : undefined,
            );
        },

        // The CLI does not report where a failed test is defined (for the safe sandbox, not even in its output).
        // So the scripts that are executed for the request are searched for the test.
        findSharedSourceOfTest(requestPath, testName, scriptType) {
            const matches = getExecutedFiles(
                resolve(collectionRootDirectory, requestPath),
                collectionRootDirectory,
            ).flatMap(({ absolutePath, level }) => {
                const { docHelper, blocks } = getBlocks(
                    absolutePath,
                    level,
                    scriptType,
                );
                const lines = blocks.flatMap((block) =>
                    getLinesOfTest(docHelper, block, testName),
                );

                return lines.length > 0 ? [{ absolutePath, level, lines }] : [];
            });

            if (matches.length != 1 || matches[0].level == "request") {
                return undefined;
            }

            const [{ absolutePath, level, lines }] = matches;

            return toSource(
                absolutePath,
                level,
                lines.length == 1 ? lines[0] : undefined,
            );
        },
    };
}

function getReportedErrors(cliOutput: string) {
    const output = stripVTControlCharacters(cliOutput).replace(/\r\n/g, "\n");
    // The path, followed by the numbered lines of the source code.
    const pattern = /^File: (.+)\n\n(?:[> ] +\d+ \|.*\n)+\n/gm;

    return Array.from(output.matchAll(pattern), (match) => ({
        filePath: match[1],
        errorText: output.slice(match.index + match[0].length),
    }));
}

/** @param errorText The output starting with the line `<error type>: <message>`. */
function hasMessage(errorText: string, message: string) {
    const separator = ": ";
    const separatorIndex = errorText.indexOf(separator);

    return (
        separatorIndex >= 0 &&
        !errorText.slice(0, separatorIndex).includes("\n") &&
        errorText
            .slice(separatorIndex + separator.length)
            .startsWith(`${message.replace(/\r\n/g, "\n")}\n`)
    );
}

/** @returns `undefined`, if the scripts of the file are not executed for the request. */
function getScriptLevel(
    filePath: string,
    requestFile: string,
    collectionRootDirectory: string,
): ScriptSource["level"] | undefined {
    const format = getFormat(filePath);

    if (!format) {
        return undefined;
    }

    if (normalizePath(filePath) == normalizePath(requestFile)) {
        return "request";
    }

    if (doesFileNameMatchCollectionSettingsFile(filePath, format)) {
        return normalizePath(dirname(filePath)) ==
            normalizePath(resolve(collectionRootDirectory))
            ? "collection"
            : undefined;
    }

    return doesFileNameMatchFolderSettingsFileName(filePath, format) &&
        isPathEqualOrDescendant(requestFile, dirname(filePath))
        ? "folder"
        : undefined;
}

/** The existing files, whose scripts are executed for the request. Empty, if the format of the request file is unknown. */
function getExecutedFiles(
    requestFile: string,
    collectionRootDirectory: string,
) {
    const format = getFormat(requestFile);

    if (!format) {
        return [];
    }

    const rootDirectory = resolve(collectionRootDirectory);
    const files: { absolutePath: string; level: ScriptSource["level"] }[] = [
        { absolutePath: requestFile, level: "request" },
        {
            absolutePath: join(
                rootDirectory,
                getCollectionSettingsFileName(format),
            ),
            level: "collection",
        },
    ];

    for (
        let directory = dirname(requestFile);
        isPathEqualOrDescendant(directory, rootDirectory) &&
        normalizePath(directory) != normalizePath(rootDirectory);
        directory = dirname(directory)
    ) {
        files.push({
            absolutePath: join(directory, getFolderSettingsFileName(format)),
            level: "folder",
        });
    }

    return files.filter(({ absolutePath }) => existsSync(absolutePath));
}

/** Reads every file only once, since there can be many failed tests. */
function createScriptBlockProvider() {
    const cache = new Map<
        string,
        { docHelper: TextDocumentHelper; blocks: JsCodeBlock[] }
    >();

    return (
        filePath: string,
        level: ScriptSource["level"],
        scriptType: ScriptType,
    ) => {
        let file = cache.get(filePath);

        if (!file) {
            const content = readFileSync(filePath).toString();
            const format = getFormat(filePath);
            const itemType = {
                collection: BrunoFileType.CollectionSettingsFile,
                folder: BrunoFileType.FolderSettingsFile,
                request: BrunoFileType.RequestFile,
            }[level];

            file = {
                docHelper: new TextDocumentHelper(content),
                blocks: format
                    ? getJsCodeBlocksFromFile(content, itemType, format, {
                          includeSingleLinePlainScalars: true,
                          skipOtherSections: true,
                      }).blocks
                    : [],
            };
            cache.set(filePath, file);
        }

        const bruBlockName = {
            [ScriptType.BeforeRequest]: RequestFileBlockName.PreRequestScript,
            [ScriptType.AfterResponse]: RequestFileBlockName.PostResponseScript,
            [ScriptType.Tests]: RequestFileBlockName.Tests,
        }[scriptType];

        return {
            docHelper: file.docHelper,
            // The names of the blocks of Yaml files end with the script type, e.g. `scripts[1]:after-response`.
            blocks: file.blocks.filter(
                ({ name }) =>
                    name == bruBlockName || name.endsWith(`:${scriptType}`),
            ),
        };
    };
}

/** @returns The 1-based numbers of the lines, in which a test with the name is defined. */
function getLinesOfTest(
    docHelper: TextDocumentHelper,
    { content, contentRange }: JsCodeBlock,
    testName: string,
) {
    return findTestDefinitions(content)
        .filter(({ name }) => name == testName)
        .flatMap(({ offset }) => {
            const position = docHelper.getPositionForOffset(
                new Position(contentRange.start.line, 0),
                contentRange.start.character + offset,
            );

            return position ? [position.line + 1] : [];
        });
}

/** @returns `undefined`, if the file extension does not belong to any collection format. */
function getFormat(filePath: string) {
    return Object.values(CollectionFormat).find(
        (format) => getFileExtensionForFormat(format) == extname(filePath),
    );
}
