import {
    BrunoRequestFile,
    CollectionFormat,
    Position,
    TextDocumentHelper,
} from "@global_shared";
import {
    CollectionOptions,
    createCollectionWithParsedFiles,
    ParsedCollectionFile,
} from "@global_shared/_testingUtils";
import { CancellationToken } from "vscode-languageserver";
import { TypedCollectionItemProvider } from "..";
import { handleCompletionRequest as handleBruCompletionRequest } from "../../bruFiles/completions/handleCompletionRequest";
import { handleHoverRequest as handleBruHoverRequest } from "../../bruFiles/hover/handleHoverRequest";
import { handleCompletionRequest as handleYamlCompletionRequest } from "../../yamlFiles/completions/handleCompletionRequest";
import { handleHoverRequest as handleYamlHoverRequest } from "../../yamlFiles/hover/handleHoverRequest";

/** The options of the collection, e.g. the keys of its `.env` file or the Bruno workspace that lists it, and of the request. */
export type RequestOptions = CollectionOptions & {
    configuredEnvironmentName?: string;
};

/** Marks the position, at which the language feature is requested. */
export const CURSOR = "§";

export interface TestFile extends ParsedCollectionFile {
    content: string;
    /** Is only set for the file at which the language feature is requested. */
    position?: Position;
    /**
     * Is only set for the file at which the language feature is requested.
     * If defined, it is the content that is stored for the file in the collection (like its last saved state), instead of `content`.
     */
    cachedContent?: string;
}

/** Requests the completions for the `source` file, in a collection that consists of the `source` file and the `otherFiles`. */
export function requestCompletions(
    format: CollectionFormat,
    source: TestFile,
    otherFiles: ParsedCollectionFile[] = [],
    options?: RequestOptions,
) {
    const params = getLanguageRequest(format, source, otherFiles, options);

    return format == CollectionFormat.Bru
        ? handleBruCompletionRequest(params)
        : handleYamlCompletionRequest(params);
}

/** Requests the hover for the `source` file, in a collection that consists of the `source` file and the `otherFiles`. */
export function requestHover(
    format: CollectionFormat,
    source: TestFile,
    otherFiles: ParsedCollectionFile[] = [],
    options?: RequestOptions,
) {
    const params = getLanguageRequest(format, source, otherFiles, options);

    return format == CollectionFormat.Bru
        ? handleBruHoverRequest(params)
        : handleYamlHoverRequest(params);
}

/** Removes the cursor marker from the content (if there is one) and determines its position. */
export function toTestFile(
    file: ParsedCollectionFile & { content: string },
): TestFile {
    const index = file.content.indexOf(CURSOR);

    if (index < 0) {
        return file;
    }

    const linesBeforeCursor = file.content.slice(0, index).split("\n");

    return {
        ...file,
        content: file.content.replace(CURSOR, ""),
        position: new Position(
            linesBeforeCursor.length - 1,
            linesBeforeCursor[linesBeforeCursor.length - 1].length,
        ),
    };
}

/** Creates a request file with the given code in its pre-request script. */
export function requestWithScript(format: CollectionFormat, code: string) {
    return format == CollectionFormat.Bru
        ? toTestFile({
              item: new BrunoRequestFile("/collection/request.bru"),
              content: `script:pre-request {\n  ${code}\n}\n`,
          })
        : toTestFile({
              item: new BrunoRequestFile("/collection/request.yml"),
              content: `runtime:\n  scripts:\n    - type: before-request\n      code: |\n        ${code}\n`,
          });
}

/** Creates a request file with the given URL. */
export function requestWithUrl(format: CollectionFormat, url: string) {
    return format == CollectionFormat.Bru
        ? toTestFile({
              item: new BrunoRequestFile("/collection/request.bru"),
              content: `get {\n  url: ${url}\n}\n`,
          })
        : toTestFile({
              item: new BrunoRequestFile("/collection/request.yml"),
              content: `http:\n  method: GET\n  url: ${url}\n`,
          });
}

/** Creates the base request for a language feature request in a JS file. */
export function getJsBaseRequest(
    text: string,
    position: Position,
    filePath = "/ws/shared/script.js",
) {
    return {
        filePath,
        documentHelper: new TextDocumentHelper(text),
        position,
        token: CancellationToken.None,
    };
}

function getLanguageRequest(
    format: CollectionFormat,
    source: TestFile,
    otherFiles: ParsedCollectionFile[],
    options?: RequestOptions,
) {
    const { collection, itemProvider } =
        createCollectionWithParsedFiles<TypedCollectionItemProvider>(
            [
                { ...source, content: source.cachedContent ?? source.content },
                ...otherFiles,
            ],
            format,
            undefined,
            options,
        );

    return {
        baseRequest: {
            filePath: source.item.getPath(),
            documentHelper: new TextDocumentHelper(source.content),
            position: source.position ?? new Position(0, 0),
            token: CancellationToken.None,
        },
        collection,
        itemProvider,
        configuredEnvironmentName: options?.configuredEnvironmentName,
    };
}
