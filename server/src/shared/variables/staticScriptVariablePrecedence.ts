import { BrunoVariableType } from "@global_shared";
import {
    EquivalentVariableReferencesFromOtherFiles,
    StaticScriptVariableReference,
} from "./interfaces";

export type StaticScriptVariableLevel = "request" | "folder" | "collection";

/** Request, folder and collection variables are the only types of static script variables. */
export function getStaticScriptVariableLevel({
    reference: { variableType },
}: StaticScriptVariableReference): StaticScriptVariableLevel {
    return variableType == BrunoVariableType.Request
        ? "request"
        : variableType == BrunoVariableType.Folder
          ? "folder"
          : "collection";
}

/**
 * Returns all definitions, starting with the ones that Bruno prefers: request before folder before collection variables,
 * and within the folder variables the nearest folder first.
 */
export function sortByPrecedence(
    groups: EquivalentVariableReferencesFromOtherFiles<StaticScriptVariableReference>[],
) {
    const levels: StaticScriptVariableLevel[] = [
        "request",
        "folder",
        "collection",
    ];
    const getRank = (definition: StaticScriptVariableReference) =>
        levels.indexOf(getStaticScriptVariableLevel(definition));

    return groups
        .flatMap(({ mostRelevantReference, otherMatchingReferences }) => [
            mostRelevantReference,
            ...otherMatchingReferences,
        ])
        .sort(
            (first, second) =>
                getRank(first) - getRank(second) ||
                first.indirectionLevel - second.indirectionLevel,
        );
}

/** E.g. "the folder variable in ../folder.bru". The path can be formatted, e.g. for Markdown. */
export function describeStaticScriptVariable(
    definition: StaticScriptVariableReference,
    formatPath: (path: string) => string = (path) => path,
) {
    const { definingFile } = definition;

    return `the ${getStaticScriptVariableLevel(definition)} variable ${
        definingFile == "." ? "of this file" : `in ${formatPath(definingFile)}`
    }`;
}
