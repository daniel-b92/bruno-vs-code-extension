import {
    getOAuth2VariableName,
    OAUTH2_TOKEN_FIELDS,
    Range,
} from "@global_shared";
import { CompletionItem, CompletionItemKind } from "vscode-languageserver";
import { VariableSpecificRequestData } from "../../interfaces";
import { GetTextEditForVariableCompletion } from "../mapVariablesToCompletions";
import {
    CollectionWithOAuth2Configs,
    getOAuth2TokenIdsForCollections,
    OAuth2TokenIdWithDefinitions,
} from "./getOAuth2TokenIdsForCollections";
import { getMarkdownForDefinitions } from "./getHoverForOAuth2Variable";

/**
 * Maps each token ID and field to a completion item for `{{$oauth2.<id>.<field>}}`.
 * Like the dynamic variables, they are only offered once the `$` has been typed.
 */
export function mapOAuth2VariablesToCompletions(
    {
        variable: { name, start, end },
        documentLineBreak,
    }: Pick<VariableSpecificRequestData, "variable" | "documentLineBreak">,
    collection: CollectionWithOAuth2Configs["collection"],
    getTextEditForCompletion: GetTextEditForVariableCompletion,
    sourceFilePath: string,
): CompletionItem[] {
    if (!name.startsWith("$")) {
        return [];
    }

    return getOAuth2TokenIdsForCollections([{ collection }]).flatMap(
        (tokenWithDefinitions) =>
            OAUTH2_TOKEN_FIELDS.map(({ name: field, description }) => {
                const label = getOAuth2VariableName(
                    tokenWithDefinitions.tokenId,
                    field,
                );

                return {
                    label,
                    labelDetails: { description: "OAuth2 token" },
                    kind: CompletionItemKind.Variable,
                    documentation: {
                        kind: "markdown" as const,
                        value: `${description}\n\n${getMarkdownForDefinitions(
                            tokenWithDefinitions.tokenId,
                            tokenWithDefinitions.definitions,
                            sourceFilePath,
                        )}`,
                    },
                    sortText: `e_${label}`,
                    textEdit: getTextEditForCompletion(
                        label,
                        new Range(start, end),
                        documentLineBreak,
                    ),
                };
            }),
    );
}

/**
 * Maps the token variables to completion items for the name in `bru.getOauth2CredentialVar("$oauth2.<id>.<field>")`.
 * Each variable is only offered once, even if it is defined in multiple collections.
 */
export function mapOAuth2VariableNamesToScriptCompletions(
    { variable: { start, end } }: Pick<VariableSpecificRequestData, "variable">,
    collections: CollectionWithOAuth2Configs[],
): CompletionItem[] {
    return getOAuth2TokenIdsForCollections(collections).flatMap(({ tokenId }) =>
        OAUTH2_TOKEN_FIELDS.map(({ name: field, description }) => {
            const label = getOAuth2VariableName(tokenId, field);

            return {
                label,
                labelDetails: { description: "OAuth2 token" },
                detail: description,
                kind: CompletionItemKind.Variable,
                sortText: `e_${label}`,
                textEdit: { newText: label, range: new Range(start, end) },
            };
        }),
    );
}

/** Maps the token IDs to completion items for the name in `bru.resetOauth2Credential("<id>")`. */
export function mapOAuth2TokenIdsToScriptCompletions(
    { variable: { start, end } }: Pick<VariableSpecificRequestData, "variable">,
    collections: CollectionWithOAuth2Configs[],
): CompletionItem[] {
    return getOAuth2TokenIdsForCollections(collections).map(
        ({ tokenId, definitions }: OAuth2TokenIdWithDefinitions) => ({
            label: tokenId,
            labelDetails: { description: "OAuth2 token ID" },
            kind: CompletionItemKind.Variable,
            sortText: `e_${tokenId}`,
            textEdit: { newText: tokenId, range: new Range(start, end) },
            documentation: {
                kind: "markdown" as const,
                value: `Used by ${definitions.length} OAuth2 config${definitions.length == 1 ? "" : "s"}.`,
            },
        }),
    );
}
