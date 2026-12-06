import {
    BrunoVariableReference,
    BrunoVariableType,
    isOAuth2VariableName,
    VariableReferenceType,
} from "@global_shared";
import { getDynamicBrunoVariableByName } from "./dynamicBrunoVariables/dynamicBrunoVariables";
import { isDynamicVariableReference } from "./isDynamicVariableReference";
import { isProcessEnvVariableName } from "./processEnvVariables/mapProcessEnvVariablesToCompletions";

export function filterDynamicReferences(
    allDynamicReferences: BrunoVariableReference[],
    referenceTypeInSourceFile: VariableReferenceType,
    variableTypeInSourceFile: BrunoVariableType,
) {
    const relevantReferenceTypes = getRelevantReferenceTypes(
        referenceTypeInSourceFile,
    );
    const relevantVariableTypes = getRelevantVariableTypes(
        variableTypeInSourceFile,
    );

    return allDynamicReferences.filter(
        ({ referenceType, variableType, scope, variableName }) =>
            isDynamicVariableReference(scope) &&
            !isProvidedByBruno(variableName) &&
            relevantReferenceTypes.includes(referenceType) &&
            relevantVariableTypes.includes(variableType),
    );
}

function getRelevantReferenceTypes(
    referenceTypeInSourceFile: VariableReferenceType,
) {
    return referenceTypeInSourceFile == VariableReferenceType.Write
        ? [VariableReferenceType.Read, VariableReferenceType.Delete]
        : [VariableReferenceType.Write];
}

function getRelevantVariableTypes(variableTypeInSourceFile: BrunoVariableType) {
    // The OAuth2 token variables are provided by Bruno, so they never come from other files.
    return variableTypeInSourceFile == BrunoVariableType.Unknown
        ? Object.values(BrunoVariableType).filter(
              (type) => type != BrunoVariableType.OAuth2Credential,
          )
        : [variableTypeInSourceFile, BrunoVariableType.Unknown];
}

/** These variables are provided by Bruno, so they are never set by the user's scripts. */
function isProvidedByBruno(variableName: string) {
    return (
        isOAuth2VariableName(variableName) ||
        isProcessEnvVariableName(variableName) ||
        getDynamicBrunoVariableByName(variableName) !== undefined
    );
}
