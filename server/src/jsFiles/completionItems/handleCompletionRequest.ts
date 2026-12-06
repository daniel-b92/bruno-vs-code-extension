import { BrunoVariableType, LineBreakType, Logger } from "@global_shared";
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
import { getCollectionNamesForDisplay } from "../shared/getCollectionNamesForDisplay";
import { hasMultipleBrunoWorkspaces } from "../shared/hasMultipleBrunoWorkspaces";
import { mapProcessEnvKeysToScriptCompletions } from "../../shared/variables/processEnvVariables/mapProcessEnvVariablesToCompletions";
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

    if (variableRelatedFunction.variableType == BrunoVariableType.Global) {
        return getCompletionsForGlobalEnvVariables(
            baseRequest,
            variableRelatedFunction,
            [{ collection, configuredEnvironmentName }],
            logger,
        );
    }

    return variableRelatedFunction.variableType == BrunoVariableType.Collection
        ? getCompletionsForCollectionVariables(
              baseRequest,
              collection,
              variableRelatedFunction,
          )
        : getCompletionsForEnvVariables(
              baseRequest,
              variableRelatedFunction,
              [{ collection, configuredEnvironmentName }],
              { showCollectionNames: false },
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
        ],
    );

    if (variableRelatedFunction == undefined) {
        return undefined;
    }

    if (variableRelatedFunction.variableType == BrunoVariableType.ProcessEnv) {
        const collectionNames = getCollectionNamesForDisplay(collections);

        return mapProcessEnvKeysToScriptCompletions(
            variableRelatedFunction,
            collections.map(({ collection }) => ({
                collection,
                collectionName: collectionNames.get(
                    collection.getRootDirectory(),
                ),
            })),
        );
    }

    if (variableRelatedFunction.variableType == BrunoVariableType.Global) {
        return getCompletionsForGlobalEnvVariables(
            baseRequest,
            variableRelatedFunction,
            collections,
            logger,
        );
    }

    return getCompletionsForEnvVariables(
        baseRequest,
        variableRelatedFunction,
        collections,
        { showCollectionNames: true },
        logger,
    );
}

/** Creates exactly one completion item per variable name, regardless of how many global environments or Bruno workspaces define it. */
function getCompletionsForGlobalEnvVariables(
    { token }: LanguageFeatureBaseRequest,
    { type }: VariableRelatedFunction,
    collections: JsFileInContextRootRequest["collections"],
    logger?: Logger,
): CompletionItem[] {
    const matches = getMatchingGlobalEnvDefinitionsForCollections(
        collections,
        undefined,
        hasMultipleBrunoWorkspaces(collections),
    );

    if (token.isCancellationRequested) {
        addLogEntryForCancellation(logger);
        return [];
    }

    return mapStaticEnvVariablesFromMultipleCollectionsToCompletions(
        type,
        matches,
        { isGlobal: true },
    );
}

/** Creates exactly one completion item per variable name, regardless of how many environments or collections define it. */
function getCompletionsForEnvVariables(
    { token }: LanguageFeatureBaseRequest,
    { type }: VariableRelatedFunction,
    collections: JsFileInContextRootRequest["collections"],
    { showCollectionNames }: { showCollectionNames: boolean },
    logger?: Logger,
): CompletionItem[] | undefined {
    const matches = getMatchingEnvDefinitionsForCollections(
        collections,
        undefined,
        showCollectionNames,
    );

    if (token.isCancellationRequested) {
        addLogEntryForCancellation(logger);
        return [];
    }

    return mapStaticEnvVariablesFromMultipleCollectionsToCompletions(
        type,
        matches,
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
