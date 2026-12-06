import { Range } from "@global_shared";
import { VariableSpecificRequestData } from "../interfaces";
import { CompletionItem, CompletionItemKind } from "vscode-languageserver";
import {
    StaticEnvVariablesForCompletion,
    getEnvironmentDescriptionPrefix,
    getEnvironmentWarning,
    getSingleEnvironmentLabel,
    groupByVariableKey,
} from "./staticEnvVariableCompletionUtils";
import { GetTextEditForVariableCompletion } from "../variables/mapVariablesToCompletions";

export function mapStaticEnvVariablesToCompletions(
    {
        variable: { start, end },
        functionType,
        documentLineBreak,
    }: VariableSpecificRequestData,
    matchingStaticEnvVariables: StaticEnvVariablesForCompletion[],
    modifications?: {
        prefixForSortText?: string;
        /** Whether the variables are defined in the global environments of a Bruno workspace (instead of the environments of the collection). */
        isGlobal?: boolean;
        getTextEditForCompletion?: GetTextEditForVariableCompletion;
    },
) {
    const definitionsByKey = groupByVariableKey(
        matchingStaticEnvVariables,
        ({ matchingVariableKeys }) => matchingVariableKeys,
    );

    const isGlobal = modifications?.isGlobal ?? false;

    return [...definitionsByKey.entries()].map(([key, definitions]) => {
        const isConfiguredEnv = definitions.some(
            ({ isConfiguredEnv }) => isConfiguredEnv,
        );
        const completionItem: CompletionItem = {
            label: key,
            labelDetails: {
                description: `${getEnvironmentDescriptionPrefix(functionType, isGlobal)} ${getEnvironmentLabel(definitions)}${
                    definitions.every(({ secretVariableKeys }) =>
                        secretVariableKeys?.includes(key),
                    )
                        ? " (secret)"
                        : ""
                }`,
            },
            detail: getEnvironmentWarning(
                functionType,
                definitions.map(({ environmentFile }) => environmentFile),
                isGlobal,
            ),
            kind: CompletionItemKind.Constant,
            sortText: `${modifications?.prefixForSortText ?? ""}_${isConfiguredEnv ? "a" : "b"}_${key}`,
            textEdit: modifications?.getTextEditForCompletion?.(
                key,
                new Range(start, end),
                documentLineBreak,
            ),
        };
        return completionItem;
    });
}

function getEnvironmentLabel(
    definitions: {
        environmentFile: string;
        inheritedByEnvironmentName?: string;
    }[],
) {
    if (definitions.length > 1) {
        return `(${definitions.length} environments)`;
    }

    const [{ environmentFile, inheritedByEnvironmentName }] = definitions;

    return getSingleEnvironmentLabel(
        environmentFile,
        inheritedByEnvironmentName,
    );
}
