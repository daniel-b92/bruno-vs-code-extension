import { normalizePath } from "@global_shared";
import { TypedCollection } from "..";
import {
    EquivalentVariableReferencesFromOtherFiles,
    StaticScriptVariableReference,
} from "./interfaces";
import {
    getStaticScriptVariableLevel,
    sortByPrecedence,
    StaticScriptVariableLevel,
} from "./staticScriptVariablePrecedence";

export type UsedStaticDefinition =
    | {
          level: StaticScriptVariableLevel;
          definition: StaticScriptVariableReference;
      }
    | { level: "environment"; file: string; environmentName: string }
    | { level: "global" }
    /** The relevant environment is not known (e.g. because none is configured), but the result depends on it. */
    | { level: "dependsOnEnvironment" };

type EnvironmentsOfCollection = Pick<
    TypedCollection,
    "getEnvironments" | "getEnvironmentInheritanceChain"
>;

/**
 * Determines which of the persisted definitions of a variable Bruno uses.
 * The precedence is: request > folder > environment > collection > global. Runtime variables are not considered.
 */
export function determineUsedStaticDefinition({
    scriptVariables,
    environmentMatches,
    globalEnvironmentMatches,
    environmentChain,
}: {
    /** The request, folder and collection variables with the name of the variable. */
    scriptVariables: EquivalentVariableReferencesFromOtherFiles<StaticScriptVariableReference>[];
    /** The environment files of the collection that define the variable. */
    environmentMatches: { file: string; environmentName: string }[];
    /** The global environment files that define the variable. */
    globalEnvironmentMatches: { file: string }[];
    /** The names of the relevant environment and the ones that it inherits from (nearest first). `undefined` if the relevant environment is not known. */
    environmentChain: string[] | undefined;
}): UsedStaticDefinition | undefined {
    const [definition] = sortByPrecedence(scriptVariables);
    const scriptVariable = definition && {
        level: getStaticScriptVariableLevel(definition),
        definition,
    };

    if (scriptVariable && scriptVariable.level != "collection") {
        return scriptVariable;
    }

    if (environmentChain == undefined && environmentMatches.length > 0) {
        return { level: "dependsOnEnvironment" };
    }

    const environmentMatch = environmentChain
        ?.map((environmentName) =>
            environmentMatches.find(
                (match) => match.environmentName == environmentName,
            ),
        )
        .find((match) => match != undefined);

    if (environmentMatch) {
        return {
            level: "environment",
            file: environmentMatch.file,
            environmentName: environmentMatch.environmentName,
        };
    }

    return (
        scriptVariable ??
        (globalEnvironmentMatches.length > 0 ? { level: "global" } : undefined)
    );
}

/**
 * The environment that is relevant for the source file, followed by the environments that it inherits from (nearest first).
 * `undefined` if the source file is no environment file and no environment is configured or the configured one does not exist (e.g. because it was renamed).
 */
export function getEnvironmentChain(
    collection: EnvironmentsOfCollection,
    configuredEnvironmentName: string | undefined,
    sourceFilePath: string,
) {
    const getChain = (environmentName: string) => [
        environmentName,
        ...collection.getEnvironmentInheritanceChain(environmentName),
    ];
    const configuredChain =
        configuredEnvironmentName != undefined &&
        collection
            .getEnvironments()
            .some(
                ({ environmentName }) =>
                    environmentName == configuredEnvironmentName,
            )
            ? getChain(configuredEnvironmentName)
            : undefined;
    const ownEnvironmentName = getOwnEnvironmentName(
        collection,
        sourceFilePath,
    );

    // The values in an environment file only apply if that environment or one that inherits from it is selected.
    return ownEnvironmentName == undefined ||
        configuredChain?.includes(ownEnvironmentName)
        ? configuredChain
        : getChain(ownEnvironmentName);
}

/**
 * The environments that (directly or indirectly) inherit from the one of the source file, if any of them could be selected instead.
 * That is not the case if the configured environment already determines the environment chain for the source file.
 */
export function getPossibleInheritingEnvironments(
    collection: EnvironmentsOfCollection,
    environmentChain: string[] | undefined,
    configuredEnvironmentName: string | undefined,
    sourceFilePath: string,
) {
    const ownEnvironmentName = getOwnEnvironmentName(
        collection,
        sourceFilePath,
    );

    if (
        ownEnvironmentName == undefined ||
        environmentChain?.[0] == configuredEnvironmentName
    ) {
        return [];
    }

    return collection
        .getEnvironments()
        .map(({ environmentName }) => environmentName)
        .filter(
            (environmentName) =>
                // Only relevant for inheritance loops.
                !environmentChain?.includes(environmentName) &&
                collection
                    .getEnvironmentInheritanceChain(environmentName)
                    .includes(ownEnvironmentName),
        );
}

function getOwnEnvironmentName(
    collection: EnvironmentsOfCollection,
    sourceFilePath: string,
) {
    return collection
        .getEnvironments()
        .find(
            ({ item }) =>
                normalizePath(item.getPath()) == normalizePath(sourceFilePath),
        )?.environmentName;
}
