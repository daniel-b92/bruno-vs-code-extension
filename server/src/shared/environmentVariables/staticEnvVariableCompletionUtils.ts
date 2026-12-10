import { parse } from "path";
import {
    getMatchingDefinitionsFromEnvFiles,
    VariableReferenceType,
} from "@global_shared";

/** The definitions of environment variables that match a variable, for the environments of a collection or the global environments of a Bruno workspace. */
export type MatchingEnvDefinitions = ReturnType<
    typeof getMatchingDefinitionsFromEnvFiles
>;

/** The variables that are defined in environment files, in the form that is needed for mapping them to completion items. */
export interface StaticEnvVariablesForCompletion {
    environmentFile: string;
    environmentName: string;
    matchingVariableKeys: string[];
    /** The keys of the variables that are secret. For them, the keys are known, but never the values. */
    secretVariableKeys?: string[];
    isConfiguredEnv: boolean;
    inheritedByEnvironmentName?: string;
}

export function toStaticEnvVariablesForCompletion(
    matches: MatchingEnvDefinitions,
): StaticEnvVariablesForCompletion[] {
    return matches.map(
        ({
            file,
            environmentName,
            matchingVariables,
            isConfiguredEnv,
            inheritedByEnvironmentName,
        }) => ({
            environmentFile: file,
            environmentName,
            matchingVariableKeys: matchingVariables.map(({ key }) => key),
            secretVariableKeys: matchingVariables
                .filter(({ secret }) => secret)
                .map(({ key }) => key),
            isConfiguredEnv,
            inheritedByEnvironmentName,
        }),
    );
}

/**
 * The prefix for the description of completion items for persistent environment variables. Write and delete functions are marked with a warning.
 * Global environments are the ones of a Bruno workspace.
 */
export function getEnvironmentDescriptionPrefix(
    referenceType: VariableReferenceType,
    isGlobal = false,
) {
    const name = isGlobal ? "Global env" : "Env";

    switch (referenceType) {
        case VariableReferenceType.Write:
            return `⚠ ${name}`;
        case VariableReferenceType.Delete:
            return `⚠ Delete ${name}`;
        default:
            return name;
    }
}

/** Groups the items by the variable keys they provide. An item that provides a key multiple times is only added once to the group of that key. */
export function groupByVariableKey<T>(
    items: T[],
    getKeys: (item: T) => string[],
) {
    const itemsByKey = new Map<string, T[]>();

    for (const item of items) {
        for (const key of new Set(getKeys(item))) {
            itemsByKey.set(key, [...(itemsByKey.get(key) ?? []), item]);
        }
    }

    return itemsByKey;
}

export function getSingleEnvironmentLabel(
    environmentFile: string,
    inheritedByEnvironmentName?: string,
) {
    const environmentName = parse(environmentFile).name;

    return inheritedByEnvironmentName
        ? `'${environmentName}' (inherited by '${inheritedByEnvironmentName}')`
        : `'${environmentName}'`;
}

/** Returns `undefined` for functions that only read the variable. */
export function getEnvironmentWarning(
    referenceType: VariableReferenceType,
    environmentFiles: string[],
    isGlobal = false,
) {
    if (referenceType == VariableReferenceType.Read) {
        return undefined;
    }

    const environments =
        environmentFiles.length == 1
            ? `env '${parse(environmentFiles[0]).name}'`
            : `${environmentFiles.length} environments`;

    const kind = isGlobal ? "global environment" : "environment";

    // Only the active environment is affected at runtime, so the environments are only named as the places where the variable is defined.
    return referenceType == VariableReferenceType.Delete
        ? `WARNING: Will delete the variable in the active ${kind} (defined in ${environments})`
        : `WARNING: Will overwrite persistent ${kind} variable from ${environments}`;
}
