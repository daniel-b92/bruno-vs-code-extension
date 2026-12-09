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
    /** No environment is configured, but the result depends on it. */
    | { level: "dependsOnEnvironment" };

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
    /** The name of the configured environment, followed by the names of the environments that it inherits from (nearest first). `undefined` if no environment is configured. */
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

/** The configured environment followed by the environments that it inherits from (nearest first). `undefined` if no environment is configured. */
export function getEnvironmentChain(
    collection: {
        getEnvironmentInheritanceChain: (environmentName: string) => string[];
    },
    configuredEnvironmentName: string | undefined,
) {
    return configuredEnvironmentName
        ? [
              configuredEnvironmentName,
              ...collection.getEnvironmentInheritanceChain(
                  configuredEnvironmentName,
              ),
          ]
        : undefined;
}
