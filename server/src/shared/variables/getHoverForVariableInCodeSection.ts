import { BrunoVariableType, Logger } from "@global_shared";
import { getHoverForBrunoVariable } from "./getHoverForBrunoVariable";
import { VariableSectionRequest } from "./interfaces";
import { getCollectionWithOAuth2Configs } from "./oAuth2Credentials/getOAuth2TokenIdsForCollections";
import { getHoverForOAuth2Reference } from "./oAuth2Credentials/getHoverForOAuth2Variable";
import { getHoverForProcessEnvVariable } from "./processEnvVariables/getHoverForProcessEnvVariable";

export function getHoverForVariableInCodeSection(
    fullRequest: VariableSectionRequest,
    configuredEnvironmentName?: string,
) {
    const {
        request: { token, position },
        file: { sectionContainingPosition },
        logger,
    } = fullRequest;

    const variableReference = sectionContainingPosition.variableReferences.find(
        ({ variableNameRange }) => variableNameRange.contains(position),
    );

    if (!variableReference) {
        return undefined;
    }

    if (token.isCancellationRequested) {
        addLogEntryForCancellation(logger);
        return undefined;
    }

    if (variableReference.variableType == BrunoVariableType.ProcessEnv) {
        return getHoverForProcessEnvVariable(
            [{ collection: fullRequest.file.collection }],
            variableReference.variableName,
            fullRequest.request.filePath,
        );
    }

    if (variableReference.variableType == BrunoVariableType.OAuth2Credential) {
        return getHoverForOAuth2Reference(
            [getCollectionWithOAuth2Configs(fullRequest)],
            variableReference.variableName,
            variableReference.referenceType,
            fullRequest.request.filePath,
        );
    }

    return getHoverForBrunoVariable(
        fullRequest,
        variableReference,
        configuredEnvironmentName,
    );
}

function addLogEntryForCancellation(logger?: Logger) {
    logger?.debug(
        "Cancellation requested while trying to determine hover for position in code section.",
    );
}
