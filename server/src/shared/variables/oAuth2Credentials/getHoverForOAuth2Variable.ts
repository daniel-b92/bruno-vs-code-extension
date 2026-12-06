import { dirname, relative } from "path";
import { pathToFileURL } from "url";
import {
    getOAuth2TokenIdFromVariableName,
    VariableReferenceType,
} from "@global_shared";
import { Hover } from "vscode-languageserver";
import { wrapInCodeSpan } from "../../markdown/wrapInCodeSpan";
import {
    CollectionWithOAuth2Configs,
    getOAuth2TokenIdsForCollections,
    OAuth2TokenDefinition,
} from "./getOAuth2TokenIdsForCollections";

/**
 * Returns `undefined` if no OAuth2 config of the given collections defines the token ID.
 */
export function getHoverForOAuth2Variable(
    collections: CollectionWithOAuth2Configs[],
    tokenId: string,
    sourceFilePath: string,
): Hover | undefined {
    const match = getOAuth2TokenIdsForCollections(collections).find(
        ({ tokenId: existingId }) => existingId == tokenId,
    );

    if (!match) {
        return undefined;
    }

    return {
        contents: {
            kind: "markdown",
            value: getMarkdownForDefinitions(
                tokenId,
                match.definitions,
                sourceFilePath,
            ),
        },
    };
}

/**
 * @param name The full variable name `$oauth2.<id>.<field>` for read references, or the plain token ID for delete references (`bru.resetOauth2Credential`).
 * Returns `undefined` for unknown token IDs.
 */
export function getHoverForOAuth2Reference(
    collections: CollectionWithOAuth2Configs[],
    name: string,
    referenceType: VariableReferenceType,
    sourceFilePath: string,
): Hover | undefined {
    const tokenId =
        referenceType == VariableReferenceType.Delete
            ? name
            : getOAuth2TokenIdFromVariableName(
                  name,
                  getOAuth2TokenIdsForCollections(collections).map(
                      ({ tokenId }) => tokenId,
                  ),
              );

    return tokenId === undefined
        ? undefined
        : getHoverForOAuth2Variable(collections, tokenId, sourceFilePath);
}

/** Also used for the documentation of completion items. */
export function getMarkdownForDefinitions(
    tokenId: string,
    definitions: OAuth2TokenDefinition[],
    sourceFilePath: string,
) {
    const lines = definitions.map(
        (definition) => `- ${getDefinitionText(definition, sourceFilePath)}`,
    );

    return [
        `**OAuth2 token** ${wrapInCodeSpan(tokenId)}`,
        `Defined in:\n\n${lines.join("\n")}`,
        ...(hasMultipleDefinitionsInSameCollection(definitions)
            ? [
                  "Configs of a collection with the same token ID share one token only if their token URLs match as well (Bruno stores tokens per collection, token URL and ID).",
              ]
            : []),
    ].join("\n\n");
}

function hasMultipleDefinitionsInSameCollection(
    definitions: OAuth2TokenDefinition[],
) {
    const collectionNames = definitions.map(
        ({ collectionName }) => collectionName,
    );

    return new Set(collectionNames).size < collectionNames.length;
}

function getDefinitionText(
    { filePath, sectionName, range, collectionName }: OAuth2TokenDefinition,
    sourceFilePath: string,
) {
    const link = `${pathToFileURL(filePath).href}#L${range.start.line + 1}`;
    const collection =
        collectionName === undefined
            ? ""
            : ` (collection ${wrapInCodeSpan(collectionName)})`;

    return `[${wrapInCodeSpan(relative(dirname(sourceFilePath), filePath))}](${link}), ${wrapInCodeSpan(sectionName)}${collection}`;
}
