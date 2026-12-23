import { existsSync, readFileSync } from "fs";
import { dirname, extname, relative, resolve, sep } from "path";
import { stripVTControlCharacters } from "util";
import {
    BrunoFileType,
    CollectionFormat,
    doesFileNameMatchCollectionSettingsFile,
    doesFileNameMatchFolderSettingsFileName,
    getCodeBlockBoundsFromBruFile,
    getFileExtensionForFormat,
    getScriptBlocksFromYamlFile,
    isPathEqualOrDescendant,
    normalizePath,
    RequestFileBlockName,
    ScriptType,
    TextDocumentHelper,
} from "@global_shared";

export interface ScriptErrorSource {
    level: "collection" | "folder" | "request";
    /** Relative to the collection root directory, with `/` as separator. */
    relativePath: string;
    absolutePath: string;
    /** 1-based number of the first line of the script. Undefined, if it can't be determined. */
    line?: number;
}

/**
 * @param requestPath Path of the executed request, relative to the collection root directory.
 * @returns `undefined`, if the file with the failed script is not known for sure.
 */
export type ScriptErrorSourceFinder = (
    requestPath: string,
    errorMessage: string,
    scriptType: ScriptType,
) => ScriptErrorSource | undefined;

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
export function createScriptErrorSourceFinder(
    cliOutput: string,
    collectionRootDirectory: string,
): ScriptErrorSourceFinder {
    const reportedErrors = getReportedErrors(cliOutput);

    return (requestPath, errorMessage, scriptType) => {
        const requestFile = resolve(collectionRootDirectory, requestPath);

        // The output does not tell which request an error belongs to, so only the message and the location of the file can be used.
        const candidates = new Map(
            reportedErrors
                .filter(({ errorText }) => hasMessage(errorText, errorMessage))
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

        return existsSync(absolutePath)
            ? {
                  level,
                  relativePath: relative(collectionRootDirectory, absolutePath)
                      .split(sep)
                      .join("/"),
                  absolutePath,
                  line: getFirstLineOfScript(absolutePath, level, scriptType),
              }
            : undefined;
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
): ScriptErrorSource["level"] | undefined {
    const format = getFormat(filePath);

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

function getFirstLineOfScript(
    filePath: string,
    level: ScriptErrorSource["level"],
    scriptType: ScriptType,
) {
    const docHelper = new TextDocumentHelper(readFileSync(filePath).toString());

    if (getFormat(filePath) == CollectionFormat.Bru) {
        const blockName = {
            [ScriptType.BeforeRequest]: RequestFileBlockName.PreRequestScript,
            [ScriptType.AfterResponse]: RequestFileBlockName.PostResponseScript,
            [ScriptType.Tests]: RequestFileBlockName.Tests,
        }[scriptType];
        const block = getCodeBlockBoundsFromBruFile(docHelper).find(
            ({ name }) => name == blockName,
        );

        // The script starts in the line after the opening bracket. Lines are 0-based.
        return block ? block.openingBracket.line + 2 : undefined;
    }

    const itemType = {
        collection: BrunoFileType.CollectionSettingsFile,
        folder: BrunoFileType.FolderSettingsFile,
        request: BrunoFileType.RequestFile,
    }[level];
    const block = getScriptBlocksFromYamlFile(docHelper, itemType, {
        includeSingleLinePlainScalars: true,
        skipOtherSections: true,
    }).blocks.find((candidate) => candidate.scriptType == scriptType);

    return block ? block.contentRange.start.line + 1 : undefined;
}

function getFormat(filePath: string) {
    return extname(filePath) == getFileExtensionForFormat(CollectionFormat.Yaml)
        ? CollectionFormat.Yaml
        : CollectionFormat.Bru;
}
