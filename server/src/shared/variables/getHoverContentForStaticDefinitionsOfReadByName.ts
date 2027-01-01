import { BrunoVariableType } from "@global_shared";
import { getHoverContentForStaticEnvVariables } from "../environmentVariables/getHoverContentForStaticEnvVariables";
import { wrapInCodeSpan } from "../markdown/wrapInCodeSpan";
import { wrapInCodeSpanForTableCell } from "../markdown/wrapInCodeSpanForTableCell";
import {
    determineUsedStaticDefinition,
    UsedStaticDefinition,
} from "./determineUsedStaticDefinition";
import {
    EquivalentVariableReferencesFromOtherFiles,
    StaticScriptVariableReference,
} from "./interfaces";
import {
    describeStaticScriptVariable,
    getStaticScriptVariableLevel,
    getVariableTypesOverriding,
    sortByPrecedence,
} from "./staticScriptVariablePrecedence";

type EnvironmentMatches = (Parameters<
    typeof getHoverContentForStaticEnvVariables
>[0][number] & { environmentName: string })[];

/**
 * The content for all persisted definitions of a variable that is read by name (e.g. via `{{name}}`),
 * which shows the definition that Bruno uses.
 */
export function getHoverContentForStaticDefinitionsOfReadByName(definitions: {
    scriptVariables: EquivalentVariableReferencesFromOtherFiles<StaticScriptVariableReference>[];
    environmentMatches: EnvironmentMatches;
    globalEnvironmentMatches: EnvironmentMatches;
    environmentChain: string[] | undefined;
    /** `false` for reads in an environment file whose values do not apply if the configured environment is selected. */
    isConfiguredEnvironmentRelevant: boolean;
    /** Only relevant for reads in environment files. The variables of these environments override the ones of the environment chain if they are selected. */
    possibleInheritingEnvironments: string[];
    /** The types of the variables with the same name that scripts may set before the read. */
    typesOfDynamicWrites: BrunoVariableType[];
    /** Only relevant for reads in environment files and in folder and collection settings files. They override all other definitions for the requests that they apply to. */
    definitionsInDescendants: Pick<
        StaticScriptVariableReference,
        "reference" | "definingFile"
    >[];
}) {
    const {
        scriptVariables,
        environmentMatches,
        globalEnvironmentMatches,
        environmentChain,
        isConfiguredEnvironmentRelevant,
        possibleInheritingEnvironments,
        typesOfDynamicWrites,
        definitionsInDescendants,
    } = definitions;
    const used = determineUsedStaticDefinition(definitions);
    const hasScriptVariables = scriptVariables.length > 0;

    // Without competing definitions, there is nothing to explain for the environments.
    const noteForDependency =
        used?.level == "dependsOnEnvironment" &&
        (hasScriptVariables || globalEnvironmentMatches.length > 0)
            ? "_Depends on the selected environment._"
            : undefined;
    // If the used definition depends on the environment, it can also be the one for environments without the variable.
    const lowestLevelOfUsed =
        used?.level != "dependsOnEnvironment"
            ? used?.level
            : hasScriptVariables
              ? "collection"
              : globalEnvironmentMatches.length > 0
                ? "global"
                : "environment";
    const isMaybeOverriddenAtRuntime =
        lowestLevelOfUsed != undefined &&
        getVariableTypesOverriding(lowestLevelOfUsed).some((type) =>
            typesOfDynamicWrites.includes(type),
        );

    return [
        getHoverContentForStaticEnvVariables(environmentMatches),
        environmentMatches.length > 0
            ? getNoteForEnvironments(used, {
                  // The table only marks the configured environment.
                  mentionUsedEnvironment:
                      hasScriptVariables ||
                      (!isConfiguredEnvironmentRelevant &&
                          environmentMatches.length > 1),
                  ownEnvironmentName: isConfiguredEnvironmentRelevant
                      ? undefined
                      : environmentChain?.[0],
              })
            : undefined,
        getHoverContentForStaticEnvVariables(globalEnvironmentMatches, {
            isGlobal: true,
        }),
        globalEnvironmentMatches.length > 0
            ? getNoteForGlobalVariables(used, scriptVariables)
            : undefined,
        getTableForScriptVariables(scriptVariables, used),
        noteForDependency,
        used
            ? getNoteForInheritingEnvironments(
                  environmentMatches,
                  possibleInheritingEnvironments,
              )
            : undefined,
        used ? getNoteForDescendants(definitionsInDescendants) : undefined,
        isMaybeOverriddenAtRuntime
            ? "_May be overridden at runtime by the dynamic references above._"
            : undefined,
    ]
        .filter((content) => content !== undefined)
        .join("\n\n");
}

function getNoteForInheritingEnvironments(
    environmentMatches: EnvironmentMatches,
    possibleInheritingEnvironments: string[],
) {
    // One example is enough. The sorting ensures that it does not depend on the order of the cached items.
    const [example] = environmentMatches
        .map(({ environmentName }) => environmentName)
        .filter((name) => possibleInheritingEnvironments.includes(name))
        .sort((first, second) => first.localeCompare(second));

    return example != undefined
        ? `_May be overridden by environments that inherit from this one, e.g. by ${wrapInCodeSpan(example)}._`
        : undefined;
}

function getNoteForDescendants(
    definitions: Pick<
        StaticScriptVariableReference,
        "reference" | "definingFile"
    >[],
) {
    // One example is enough. The sorting ensures that it does not depend on the order of the cached items.
    const [example] = definitions
        .slice()
        .sort((first, second) =>
            first.definingFile.localeCompare(second.definingFile),
        );

    return example
        ? `_May be overridden for individual requests, e.g. by ${describeStaticScriptVariable(example, wrapInCodeSpan)}._`
        : undefined;
}

function getNoteForEnvironments(
    used: UsedStaticDefinition | undefined,
    {
        mentionUsedEnvironment,
        ownEnvironmentName,
    }: {
        mentionUsedEnvironment: boolean;
        /** Only set for reads in an environment file for which the configured environment is not relevant. */
        ownEnvironmentName: string | undefined;
    },
) {
    if (used?.level == "environment") {
        return mentionUsedEnvironment
            ? `_Bruno uses the definition of the environment ${wrapInCodeSpan(used.environmentName)}._`
            : undefined;
    }

    // Collection and global variables never override environment variables.
    const noteForOverride = getNoteForOverride(used, [
        "collection",
        "global",
        "dependsOnEnvironment",
    ]);

    // Otherwise, the listed environments (especially the configured one) would look like they apply.
    return (
        noteForOverride ??
        (ownEnvironmentName != undefined
            ? `_The environment ${wrapInCodeSpan(ownEnvironmentName)} neither defines nor inherits this variable._`
            : undefined)
    );
}

function getNoteForGlobalVariables(
    used: UsedStaticDefinition | undefined,
    scriptVariables: EquivalentVariableReferencesFromOtherFiles<StaticScriptVariableReference>[],
) {
    if (used?.level == "dependsOnEnvironment") {
        // Whichever environment is selected, a collection variable overrides the global variable.
        const [definition] = sortByPrecedence(scriptVariables);

        return definition
            ? `_Overridden by ${describeStaticScriptVariable(definition, wrapInCodeSpan)}._`
            : undefined;
    }

    return getNoteForOverride(used, ["global"]);
}

function getNoteForOverride(
    used: UsedStaticDefinition | undefined,
    levelsWithoutOverride: UsedStaticDefinition["level"][],
) {
    if (!used || levelsWithoutOverride.includes(used.level)) {
        return undefined;
    }

    if (used.level == "environment") {
        return `_Overridden by the variable of the environment ${wrapInCodeSpan(used.environmentName)}._`;
    }

    return "definition" in used
        ? `_Overridden by ${describeStaticScriptVariable(used.definition, wrapInCodeSpan)}._`
        : undefined;
}

function getTableForScriptVariables(
    scriptVariables: EquivalentVariableReferencesFromOtherFiles<StaticScriptVariableReference>[],
    used: UsedStaticDefinition | undefined,
) {
    if (scriptVariables.length == 0) {
        return undefined;
    }

    const getTextForUsedColumn = (definition: StaticScriptVariableReference) =>
        used?.level == "dependsOnEnvironment"
            ? "-"
            : used && "definition" in used && used.definition == definition
              ? "&#x2611;"
              : "overridden";

    return [
        "**Request / folder / collection variables:**",
        "| file | level | section | used |",
        "| :--------------- | :----------------: | :----------------: | :----------------: |",
        ...sortByPrecedence(scriptVariables).map(
            (definition) =>
                `| ${wrapInCodeSpanForTableCell(definition.definingFile)} | ${getStaticScriptVariableLevel(definition)} | ${wrapInCodeSpanForTableCell(definition.sectionName)} | ${getTextForUsedColumn(definition)} |`,
        ),
    ].join("\n");
}
