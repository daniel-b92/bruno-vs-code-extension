import {
    BrunoVariableReference,
    BrunoVariableType,
    LineBreakType,
    VariableReferenceType,
} from "@global_shared";
import { CompletionItem } from "vscode-languageserver";
import { mapVariablesToCompletions } from "./mapVariablesToCompletions";
import { VariableSectionRequest } from "./interfaces";
import { getAllVariableReferences } from "./getAllVariableReferences";
import { mapProcessEnvKeysToScriptCompletions } from "./processEnvVariables/mapProcessEnvVariablesToCompletions";
import { getCollectionWithOAuth2Configs } from "./oAuth2Credentials/getOAuth2TokenIdsForCollections";
import {
    mapOAuth2TokenIdsToScriptCompletions,
    mapOAuth2VariableNamesToScriptCompletions,
} from "./oAuth2Credentials/mapOAuth2VariablesToCompletions";
import { toStaticEnvVariablesForCompletion } from "../environmentVariables/staticEnvVariableCompletionUtils";

export function getCompletionsForVariableInCodeSection(
    fullRequest: VariableSectionRequest,
    configuredEnvironment?: string,
): CompletionItem[] {
    const {
        request: { position },
        file: { sectionContainingPosition },
    } = fullRequest;

    const variableReference = sectionContainingPosition.variableReferences.find(
        ({ variableNameRange }) => variableNameRange.contains(position),
    );

    if (variableReference) {
        return getResultsForVariable(
            fullRequest,
            variableReference,
            configuredEnvironment,
        );
    }

    return [];
}

function getResultsForVariable(
    fullRequest: VariableSectionRequest,
    variableReference: BrunoVariableReference,
    configuredEnvironment?: string,
) {
    const { referenceType, variableType, variableName, variableNameRange } =
        variableReference;

    if (variableType == BrunoVariableType.ProcessEnv) {
        return mapProcessEnvKeysToScriptCompletions(
            { variable: { name: variableName, ...variableNameRange } },
            [{ collection: fullRequest.file.collection }],
        );
    }

    if (variableType == BrunoVariableType.OAuth2Credential) {
        const requestData = {
            variable: { name: variableName, ...variableNameRange },
        };
        const collections = [getCollectionWithOAuth2Configs(fullRequest)];

        return referenceType == VariableReferenceType.Delete
            ? mapOAuth2TokenIdsToScriptCompletions(requestData, collections)
            : mapOAuth2VariableNamesToScriptCompletions(
                  requestData,
                  collections,
              );
    }

    const allRefs = getAllVariableReferences(fullRequest, variableReference, {
        configuredEnvironment,
    });

    if (!allRefs) {
        return [];
    }

    const {
        staticReferences: {
            fromEnvironmentFiles,
            fromGlobalEnvironmentFiles,
            fromScriptVariableBlocks,
        },
        dynamicReferences: { withinSameFile, fromOtherFiles },
    } = allRefs;

    return mapVariablesToCompletions(
        {
            staticEnvVariables:
                toStaticEnvVariablesForCompletion(fromEnvironmentFiles),
            staticGlobalEnvVariables: toStaticEnvVariablesForCompletion(
                fromGlobalEnvironmentFiles,
            ),
            staticScriptVariables: fromScriptVariableBlocks,
            dynamicVariables: {
                fromSameFile: withinSameFile,
                fromOtherFiles,
            },
        },
        {
            functionType: referenceType,
            variableType,
            variable: { name: variableName, ...variableNameRange },
            documentLineBreak:
                fullRequest.request.documentHelper.getMostUsedLineBreak() ??
                LineBreakType.Lf,
        },
    );
}
