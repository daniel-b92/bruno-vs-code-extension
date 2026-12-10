import { BrunoVariableType } from "@global_shared";
import {
    EquivalentVariableReferencesFromOtherFiles,
    StaticScriptVariableReference,
} from "./interfaces";

export type StaticScriptVariableLevel = "request" | "folder" | "collection";

/**
 * Returns the types of variables that override a persisted definition of the given level, if a script sets them.
 * That includes the type of the definition itself because scripts replace the persisted value.
 */
export function getVariableTypesOverriding(
    level: StaticScriptVariableLevel | "environment" | "global",
) {
    const typesByPrecedence = [
        BrunoVariableType.Runtime,
        BrunoVariableType.Request,
        BrunoVariableType.Folder,
        BrunoVariableType.Environment,
        BrunoVariableType.Collection,
        BrunoVariableType.Global,
    ];
    const typeOfDefinition = {
        request: BrunoVariableType.Request,
        folder: BrunoVariableType.Folder,
        environment: BrunoVariableType.Environment,
        collection: BrunoVariableType.Collection,
        global: BrunoVariableType.Global,
    }[level];

    return typesByPrecedence.slice(
        0,
        typesByPrecedence.indexOf(typeOfDefinition) + 1,
    );
}

/** Request, folder and collection variables are the only types of static script variables. */
export function getStaticScriptVariableLevel({
    reference: { variableType },
}: Pick<
    StaticScriptVariableReference,
    "reference"
>): StaticScriptVariableLevel {
    return variableType == BrunoVariableType.Request
        ? "request"
        : variableType == BrunoVariableType.Folder
          ? "folder"
          : "collection";
}

/**
 * Returns all definitions, starting with the ones that Bruno prefers: request before folder before collection variables,
 * and within the folder variables the nearest folder first. If a file defines a variable multiple times, Bruno uses the last definition.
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
    const getLine = ({ reference }: StaticScriptVariableReference) =>
        reference.variableNameRange.start.line;

    return groups
        .flatMap(({ mostRelevantReference, otherMatchingReferences }) => [
            mostRelevantReference,
            ...otherMatchingReferences,
        ])
        .sort(
            (first, second) =>
                getRank(first) - getRank(second) ||
                first.indirectionLevel - second.indirectionLevel ||
                getLine(second) - getLine(first),
        );
}

/** E.g. "the folder variable in ../folder.bru". The path can be formatted, e.g. for Markdown. */
export function describeStaticScriptVariable(
    definition: Pick<
        StaticScriptVariableReference,
        "reference" | "definingFile"
    >,
    formatPath: (path: string) => string = (path) => path,
) {
    const { definingFile } = definition;

    return `the ${getStaticScriptVariableLevel(definition)} variable ${
        definingFile == "." ? "of this file" : `in ${formatPath(definingFile)}`
    }`;
}
