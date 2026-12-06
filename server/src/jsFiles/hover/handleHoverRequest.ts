import { BrunoVariableType, Logger } from "@global_shared";
import {
    getHoverContentForStaticEnvVariables,
    JsFileInContextRootRequest,
    LanguageRequestWithTestEnvironmentInfo,
} from "../../shared";
import { getContentForStaticScriptVarsReferences } from "../../shared/variables/getHoverForBrunoVariable";
import { getVariableRelatedFunctionForRequest } from "../shared/getVariableRelatedFunctionForRequest";
import { getMatchingEnvDefinitionsForCollections } from "../shared/getMatchingEnvDefinitionsForCollections";
import { getMatchingGlobalEnvDefinitionsForCollections } from "../shared/getMatchingGlobalEnvDefinitionsForCollections";
import { getCollectionsWithProcessEnvFiles } from "../shared/getCollectionsWithProcessEnvFiles";
import { getStaticCollectionVariableDefinitions } from "../shared/getStaticCollectionVariableDefinitions";
import { getCollectionsWithOAuth2Configs } from "../shared/getCollectionsWithOAuth2Configs";
import { getHoverForOAuth2Reference } from "../../shared/variables/oAuth2Credentials/getHoverForOAuth2Variable";
import { Hover } from "vscode-languageserver";
import { getHoverForProcessEnvVariable } from "../../shared/variables/processEnvVariables/getHoverForProcessEnvVariable";

export function handleHoverRequest({
    baseRequest,
    collection,
    configuredEnvironmentName,
    logger,
}: LanguageRequestWithTestEnvironmentInfo): Hover | undefined {
    // Collection variables are only known for JS files within a collection, since the file can only be required from scripts of that collection.
    const variableRelatedFunction = getVariableRelatedFunctionForRequest(
        baseRequest,
        [
            BrunoVariableType.Environment,
            BrunoVariableType.Global,
            BrunoVariableType.Collection,
            BrunoVariableType.ProcessEnv,
            BrunoVariableType.OAuth2Credential,
        ],
    );

    if (variableRelatedFunction == undefined) {
        return undefined;
    }
    if (baseRequest.token.isCancellationRequested) {
        addLogEntryForCancellation(logger);
        return undefined;
    }

    if (variableRelatedFunction.variableType == BrunoVariableType.ProcessEnv) {
        return getHoverForProcessEnvVariable(
            [{ collection }],
            variableRelatedFunction.variable.name,
            baseRequest.filePath,
        );
    }

    if (
        variableRelatedFunction.variableType ==
        BrunoVariableType.OAuth2Credential
    ) {
        return getHoverForOAuth2Reference(
            [{ collection }],
            variableRelatedFunction.variable.name,
            variableRelatedFunction.type,
            baseRequest.filePath,
        );
    }

    if (variableRelatedFunction.variableType == BrunoVariableType.Global) {
        return toHover(
            getHoverContentForStaticEnvVariables(
                getMatchingGlobalEnvDefinitionsForCollections(
                    [{ collection, configuredEnvironmentName }],
                    variableRelatedFunction.variable.name,
                ),
                { isGlobal: true },
            ),
        );
    }

    return toHover(
        variableRelatedFunction.variableType == BrunoVariableType.Collection
            ? getContentForStaticScriptVarsReferences(
                  getStaticCollectionVariableDefinitions(
                      baseRequest,
                      collection,
                      variableRelatedFunction.variable.name,
                  ),
                  variableRelatedFunction.type,
              )
            : getHoverContentForStaticEnvVariables(
                  getMatchingEnvDefinitionsForCollections(
                      [{ collection, configuredEnvironmentName }],
                      variableRelatedFunction.variable.name,
                      false,
                  ),
              ),
    );
}

/** Handles JS files that are not part of a collection, but within `additionalContextRoots` of at least one collection. */
export async function handleHoverRequestForJsFileInContextRoot({
    baseRequest,
    collections,
    logger,
}: JsFileInContextRootRequest) {
    const variableRelatedFunction = getVariableRelatedFunctionForRequest(
        baseRequest,
        [
            BrunoVariableType.Environment,
            BrunoVariableType.Global,
            BrunoVariableType.ProcessEnv,
            BrunoVariableType.OAuth2Credential,
        ],
    );

    if (variableRelatedFunction == undefined) {
        return undefined;
    }
    if (baseRequest.token.isCancellationRequested) {
        addLogEntryForCancellation(logger);
        return undefined;
    }

    if (variableRelatedFunction.variableType == BrunoVariableType.ProcessEnv) {
        return getHoverForProcessEnvVariable(
            getCollectionsWithProcessEnvFiles(collections),
            variableRelatedFunction.variable.name,
            baseRequest.filePath,
        );
    }

    if (
        variableRelatedFunction.variableType ==
        BrunoVariableType.OAuth2Credential
    ) {
        return getHoverForOAuth2Reference(
            getCollectionsWithOAuth2Configs(collections),
            variableRelatedFunction.variable.name,
            variableRelatedFunction.type,
            baseRequest.filePath,
        );
    }

    if (variableRelatedFunction.variableType == BrunoVariableType.Global) {
        return toHover(
            getHoverContentForStaticEnvVariables(
                getMatchingGlobalEnvDefinitionsForCollections(
                    collections,
                    variableRelatedFunction.variable.name,
                ),
                { isGlobal: true },
            ),
        );
    }

    return toHover(
        getHoverContentForStaticEnvVariables(
            getMatchingEnvDefinitionsForCollections(
                collections,
                variableRelatedFunction.variable.name,
                true,
            ),
        ),
    );
}

function toHover(content: string | undefined): Hover | undefined {
    return content
        ? { contents: { kind: "markdown", value: content } }
        : undefined;
}

function addLogEntryForCancellation(logger?: Logger) {
    logger?.debug(`Cancellation requested for hover provider for JS files.`);
}
