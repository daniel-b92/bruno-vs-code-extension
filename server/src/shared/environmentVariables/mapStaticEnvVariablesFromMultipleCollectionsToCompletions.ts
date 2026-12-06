import { VariableReferenceType } from "@global_shared";
import { CompletionItem, CompletionItemKind } from "vscode-languageserver";
import {
    getEnvironmentDescriptionPrefix,
    getEnvironmentWarning,
    getSingleEnvironmentLabel,
    groupByVariableKey,
} from "./staticEnvVariableCompletionUtils";
import { getHoverContentForStaticEnvVariables } from "./getHoverContentForStaticEnvVariables";

type MatchFromCollection = Parameters<
    typeof getHoverContentForStaticEnvVariables
>[0][number];

/**
 * Creates exactly one completion item per variable name, even if the variable is defined in multiple environments or collections.
 * The details about the definitions are provided in the documentation of the item.
 */
export function mapStaticEnvVariablesFromMultipleCollectionsToCompletions(
    functionType: VariableReferenceType,
    matches: MatchFromCollection[],
    options?: {
        /** For the global environments of Bruno workspaces. Then the name of each match is the name of the Bruno workspace instead of the collection. */
        isGlobal?: boolean;
    },
): CompletionItem[] {
    const isGlobal = options?.isGlobal ?? false;
    const matchesByKey = groupByVariableKey(matches, ({ matchingVariables }) =>
        matchingVariables.map(({ key }) => key),
    );

    return [...matchesByKey.entries()].map(([key, matchesForKey]) => {
        const collectionNames = [
            ...new Set(
                matchesForKey.flatMap(({ collectionName }) =>
                    collectionName !== undefined ? [collectionName] : [],
                ),
            ),
        ];
        const isConfiguredInAnyCollection = matchesForKey.some(
            ({ isConfiguredEnv }) => isConfiguredEnv,
        );

        return {
            label: key,
            labelDetails: {
                description: `${getEnvironmentDescriptionPrefix(functionType, isGlobal)} ${getDescriptionSuffix(matchesForKey, collectionNames, isGlobal)}${
                    matchesForKey.every(({ matchingVariables }) =>
                        matchingVariables.some(
                            (variable) =>
                                variable.key == key && variable.secret,
                        ),
                    )
                        ? " (secret)"
                        : ""
                }`,
            },
            detail: getEnvironmentWarning(
                functionType,
                matchesForKey.map(({ file }) => file),
                isGlobal,
            ),
            documentation: {
                kind: "markdown",
                value:
                    getHoverContentForStaticEnvVariables(
                        matchesForKey.map((match) => ({
                            ...match,
                            matchingVariables: match.matchingVariables.filter(
                                (variable) => variable.key == key,
                            ),
                        })),
                        { isGlobal },
                    ) ?? "",
            },
            kind: CompletionItemKind.Constant,
            sortText: `_${isConfiguredInAnyCollection ? "a" : "b"}_${key}`,
        };
    });
}

function getDescriptionSuffix(
    matchesForKey: MatchFromCollection[],
    collectionNames: string[],
    isGlobal: boolean,
) {
    const scopeName = isGlobal ? "workspace" : "collection";

    if (collectionNames.length > 1) {
        return `(multiple ${scopeName}s)`;
    }

    if (matchesForKey.length > 1) {
        return collectionNames.length == 1
            ? `${scopeName} '${collectionNames[0]}'`
            : `(${matchesForKey.length} environments)`;
    }

    const { file, inheritedByEnvironmentName } = matchesForKey[0];

    return getSingleEnvironmentLabel(file, inheritedByEnvironmentName);
}
