import {
    BrunoVariableType,
    getProcessEnvKeyFromVariableName,
    isOAuth2VariableName,
    hasVariableSupport,
    Logger,
    VariableReferenceType,
} from "@global_shared";
import { Hover } from "vscode-languageserver";
import { getHoverForDynamicBrunoVariable } from "./dynamicBrunoVariables/getHoverForDynamicBrunoVariable";
import { getHoverForBrunoVariable } from "./getHoverForBrunoVariable";
import { getHoverForVariableInCodeSection } from "./getHoverForVariableInCodeSection";
import { VariableSectionRequest } from "./interfaces";
import { getCollectionWithOAuth2Configs } from "./oAuth2Credentials/getOAuth2TokenIdsForCollections";
import { getHoverForOAuth2Reference } from "./oAuth2Credentials/getHoverForOAuth2Variable";
import { getHoverForProcessEnvVariable } from "./processEnvVariables/getHoverForProcessEnvVariable";

export function getHoverForVariableInNonCodeSection(
    fullRequest: VariableSectionRequest,
    configuredEnvironmentName?: string,
): Hover | undefined {
    const {
        file: { sectionContainingPosition },
        request: { position, token },
        logger,
    } = fullRequest;

    if (!hasVariableSupport(sectionContainingPosition.kind)) {
        return undefined;
    }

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

    // Typed references (e.g. `bru.*` calls in expressions) don't depend on the name syntax of `{{...}}` references.
    if (variableReference.variableType != BrunoVariableType.Unknown) {
        return getHoverForVariableInCodeSection(
            fullRequest,
            configuredEnvironmentName,
        );
    }

    const processEnvKey =
        variableReference.referenceType == VariableReferenceType.Read
            ? getProcessEnvKeyFromVariableName(variableReference.variableName)
            : undefined;
    if (processEnvKey !== undefined) {
        // Keys that are not defined in the `.env` file get no hover (instead of a hover for an unrelated variable).
        return getHoverForProcessEnvVariable(
            [{ collection: fullRequest.file.collection }],
            processEnvKey,
            fullRequest.request.filePath,
        );
    }

    if (
        variableReference.referenceType == VariableReferenceType.Read &&
        isOAuth2VariableName(variableReference.variableName)
    ) {
        // Unknown IDs get no hover (instead of a hover for an unrelated variable).
        return getHoverForOAuth2Reference(
            [getCollectionWithOAuth2Configs(fullRequest)],
            variableReference.variableName,
            variableReference.referenceType,
            fullRequest.request.filePath,
        );
    }

    // Unknown names (e.g. typos) fall through to the regular variable hover.
    const dynamicBrunoVariableHover =
        variableReference.referenceType == VariableReferenceType.Read
            ? getHoverForDynamicBrunoVariable(variableReference.variableName)
            : undefined;
    if (dynamicBrunoVariableHover) {
        return dynamicBrunoVariableHover;
    }

    return getHoverForBrunoVariable(
        fullRequest,
        variableReference,
        configuredEnvironmentName,
    );
}

function addLogEntryForCancellation(logger?: Logger) {
    logger?.debug(
        "Cancellation requested while trying to determine hover for position in non-code section.",
    );
}
