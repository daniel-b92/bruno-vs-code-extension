import type * as ts from "typescript/lib/tsserverlibrary";
import {
    getOriginalContentOfFileFromAnyProject,
    getOriginalFileContent,
} from "../fileContent";
import { hasExtensionOfYamlLanguage } from "../fileTypes";
import { getTypescript } from "../typescriptModule";

/** The default word separators of VS Code. */
const wordSeparators = "`~!@#$%^&*()-=+[{]}\\|;:'\",.<>/?";

/**
 * Returns the highlights that VS Code determines itself for Yaml files, i.e. all occurrences of the word at the position.
 * This follows the implementation in VS Code (`TextualDocumentHighlightProvider` in `textualHighlightProvider.ts`).
 */
export function getTextualDocumentHighlights(
    info: ts.server.PluginCreateInfo,
    fileName: string,
    position: number,
    filesToSearch: string[],
): ts.DocumentHighlights[] | undefined {
    const word = getWordAtPosition(
        getOriginalFileContent(info, fileName) ?? "",
        position,
    );

    if (word == undefined) {
        return undefined;
    }

    return filesToSearch
        .filter(hasExtensionOfYamlLanguage)
        .map((file) => ({
            fileName: file,
            highlightSpans: getOccurrences(
                getOriginalContentOfFileFromAnyProject(info, file) ?? "",
                word,
            ).map((textSpan) => ({
                textSpan,
                kind: getTypescript().HighlightSpanKind.none,
            })),
        }))
        .filter(({ highlightSpans }) => highlightSpans.length > 0);
}

/** A position directly behind a word belongs to it as well. */
function getWordAtPosition(fileContent: string, position: number) {
    // Numbers can contain characters that are separators for other words.
    const words = new RegExp(
        `-?\\d*\\.\\d\\w*|[^${escapeForCharacterClass(wordSeparators)}\\s]+`,
        "g",
    );

    for (const { 0: word, index } of fileContent.matchAll(words)) {
        if (index > position) {
            break;
        }

        if (index + word.length >= position) {
            return word;
        }
    }

    return undefined;
}

/** Only returns occurrences that are not part of a longer word. */
function getOccurrences(fileContent: string, word: string): ts.TextSpan[] {
    const noWordCharacter = `[${escapeForCharacterClass(wordSeparators)}\\s]`;
    // Words that start with a separator (e.g. `-1.5`) can directly follow other words.
    const startBoundary = wordSeparators.includes(word[0])
        ? ""
        : `(?<=^|${noWordCharacter})`;
    const occurrences = new RegExp(
        `${startBoundary}${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=$|${noWordCharacter})`,
        "g",
    );

    return Array.from(fileContent.matchAll(occurrences), ({ index }) => ({
        start: index,
        length: word.length,
    }));
}

function escapeForCharacterClass(characters: string) {
    return characters.replace(/[\\\]\-^]/g, "\\$&");
}
