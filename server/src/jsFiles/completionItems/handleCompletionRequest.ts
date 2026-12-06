import {
    BrunoVariableType,
    LineBreakType,
    Logger,
    VariableReferenceType,
} from "@global_shared";
import {
    JsFileInContextRootRequest,
    LanguageFeatureBaseRequest,
    LanguageRequestWithTestEnvironmentInfo,
    mapStaticEnvVariablesFromMultipleCollectionsToCompletions,
    TypedCollection,
} from "../../shared";
import { mapVariablesToCompletions } from "../../shared/variables/mapVariablesToCompletions";
import { getVariableRelatedFunctionForRequest } from "../shared/getVariableRelatedFunctionForRequest";
import { getMatchingEnvDefinitionsForCollections } from "../shared/getMatchingEnvDefinitionsForCollections";
import { getMatchingGlobalEnvDefinitionsForCollections } from "../shared/getMatchingGlobalEnvDefinitionsForCollections";
import { getStaticCollectionVariableDefinitions } from "../shared/getStaticCollectionVariableDefinitions";
import { getCollectionsWithProcessEnvFiles } from "../shared/getCollectionsWithProcessEnvFiles";
import { mapProcessEnvKeysToScriptCompletions } from "../../shared/variables/processEnvVariables/mapProcessEnvVariablesToCompletions";
import { getCollectionsWithOAuth2Configs } from "../shared/getCollectionsWithOAuth2Configs";
import {
    mapOAuth2TokenIdsToScriptCompletions,
    mapOAuth2VariableNamesToScriptCompletions,
} from "../../shared/variables/oAuth2Credentials/mapOAuth2VariablesToCompletions";
import { CompletionItem } from "vscode-languageserver";

type VariableRelatedFunction = NonNullable<
    ReturnType<typeof getVariableRelatedFunctionForRequest>
>;

export async function handleCompletionRequest({
    baseRequest,
    collection,
    configuredEnvironmentName,
    logger,
}: LanguageRequestWithTestEnvironmentInfo): Promise<
    CompletionItem[] | undefined
> {
    if (baseRequest.token.isCancellationRequested) {
        addLogEntryForCancellation(logger);
        return undefined;
    }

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

    if (variableRelatedFunction.variableType == BrunoVariableType.ProcessEnv) {
        return mapProcessEnvKeysToScriptCompletions(variableRelatedFunction, [
            { collection },
        ]);
    }

    if (
        variableRelatedFunction.variableType ==
        BrunoVariableType.OAuth2Credential
    ) {
        return getCompletionsForOAuth2Credentials(variableRelatedFunction, [
            { collection },
        ]);
    }

    if (variableRelatedFunction.variableType == BrunoVariableType.Global) {
        return getCompletionsForStaticEnvVariables(
            baseRequest,
            variableRelatedFunction,
            () =>
                getMatchingGlobalEnvDefinitionsForCollections(
                    [{ collection, configuredEnvironmentName }],
                    undefined,
                ),
            { isGlobal: true },
            logger,
        );
    }

    return variableRelatedFunction.variableType == BrunoVariableType.Collection
        ? getCompletionsForCollectionVariables(
              baseRequest,
              collection,
              variableRelatedFunction,
          )
        : getCompletionsForStaticEnvVariables(
              baseRequest,
              variableRelatedFunction,
              () =>
                  getMatchingEnvDefinitionsForCollections(
                      [{ collection, configuredEnvironmentName }],
                      undefined,
                      false,
                  ),
              undefined,
              logger,
          );
}

/** Handles JS files that are not part of a collection, but within `additionalContextRoots` of at least one collection. */
export async function handleCompletionRequestForJsFileInContextRoot({
    baseRequest,
    collections,
    logger,
}: JsFileInContextRootRequest): Promise<CompletionItem[] | undefined> {
    if (baseRequest.token.isCancellationRequested) {
        addLogEntryForCancellation(logger);
        return undefined;
    }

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

    if (variableRelatedFunction.variableType == BrunoVariableType.ProcessEnv) {
        return mapProcessEnvKeysToScriptCompletions(
            variableRelatedFunction,
            getCollectionsWithProcessEnvFiles(collections),
        );
    }

    if (
        variableRelatedFunction.variableType ==
        BrunoVariableType.OAuth2Credential
    ) {
        return getCompletionsForOAuth2Credentials(
            variableRelatedFunction,
            getCollectionsWithOAuth2Configs(collections),
        );
    }

    if (variableRelatedFunction.variableType == BrunoVariableType.Global) {
        return getCompletionsForStaticEnvVariables(
            baseRequest,
            variableRelatedFunction,
            () =>
                getMatchingGlobalEnvDefinitionsForCollections(
                    collections,
                    undefined,
                ),
            { isGlobal: true },
            logger,
        );
    }

    return getCompletionsForStaticEnvVariables(
        baseRequest,
        variableRelatedFunction,
        () =>
            getMatchingEnvDefinitionsForCollections(
                collections,
                undefined,
                true,
            ),
        undefined,
        logger,
    );
}

/** For `bru.getOauth2CredentialVar` the full variable names are offered, for `bru.resetOauth2Credential` the plain token IDs. */
function getCompletionsForOAuth2Credentials(
    variableRelatedFunction: VariableRelatedFunction,
    collections: Parameters<typeof mapOAuth2TokenIdsToScriptCompletions>[1],
) {
    return variableRelatedFunction.type == VariableReferenceType.Delete
        ? mapOAuth2TokenIdsToScriptCompletions(
              variableRelatedFunction,
              collections,
          )
        : mapOAuth2VariableNamesToScriptCompletions(
              variableRelatedFunction,
              collections,
          );
}

/** Creates exactly one completion item per variable name, regardless of how many environments, collections or Bruno workspaces define it. */
function getCompletionsForStaticEnvVariables(
    { token }: LanguageFeatureBaseRequest,
    { type }: VariableRelatedFunction,
    getMatches: () => Parameters<
        typeof mapStaticEnvVariablesFromMultipleCollectionsToCompletions
    >[1],
    options?: { isGlobal: true },
    logger?: Logger,
): CompletionItem[] {
    const matches = getMatches();

    if (token.isCancellationRequested) {
        addLogEntryForCancellation(logger);
        return [];
    }

    return mapStaticEnvVariablesFromMultipleCollectionsToCompletions(
        type,
        matches,
        options,
    );
}

function getCompletionsForCollectionVariables(
    baseRequest: LanguageFeatureBaseRequest,
    collection: TypedCollection,
    { type, variable }: VariableRelatedFunction,
): CompletionItem[] {
    return mapVariablesToCompletions(
        {
            staticEnvVariables: [],
            staticScriptVariables: getStaticCollectionVariableDefinitions(
                baseRequest,
                collection,
            ),
            dynamicVariables: { fromSameFile: [], fromOtherFiles: [] },
        },
        {
            variable,
            functionType: type,
            variableType: BrunoVariableType.Collection,
            documentLineBreak:
                baseRequest.documentHelper.getMostUsedLineBreak() ??
                LineBreakType.Lf,
        },
    );
}

function addLogEntryForCancellation(logger?: Logger) {
    logger?.debug(
        "Cancellation requested for completion provider for JS files.",
    );
}
