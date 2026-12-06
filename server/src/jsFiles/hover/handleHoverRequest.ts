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
import { hasMultipleBrunoWorkspaces } from "../shared/hasMultipleBrunoWorkspaces";
import { getStaticCollectionVariableDefinitions } from "../shared/getStaticCollectionVariableDefinitions";
import { Hover } from "vscode-languageserver";
import { getCollectionNamesForDisplay } from "../shared/getCollectionNamesForDisplay";
import { getHoverForProcessEnvVariable } from "../../shared/variables/processEnvVariables/getHoverForProcessEnvVariable";

type VariableRelatedFunction = NonNullable<
    ReturnType<typeof getVariableRelatedFunctionForRequest>
>;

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

    if (variableRelatedFunction.variableType == BrunoVariableType.Global) {
        return toHover(
            getContentForGlobalEnvVariables(variableRelatedFunction, [
                { collection, configuredEnvironmentName },
            ]),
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
            : getContentForEnvVariables(
                  variableRelatedFunction,
                  [{ collection, configuredEnvironmentName }],
                  { showCollectionNames: false },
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
        const collectionNames = getCollectionNamesForDisplay(collections);

        return getHoverForProcessEnvVariable(
            collections.map(({ collection }) => ({
                collection,
                collectionName: collectionNames.get(
                    collection.getRootDirectory(),
                ),
            })),
            variableRelatedFunction.variable.name,
            baseRequest.filePath,
        );
    }

    if (variableRelatedFunction.variableType == BrunoVariableType.Global) {
        return toHover(
            getContentForGlobalEnvVariables(
                variableRelatedFunction,
                collections,
            ),
        );
    }

    return toHover(
        getContentForEnvVariables(variableRelatedFunction, collections, {
            showCollectionNames: true,
        }),
    );
}

function getContentForGlobalEnvVariables(
    { variable }: VariableRelatedFunction,
    collections: JsFileInContextRootRequest["collections"],
) {
    return getHoverContentForStaticEnvVariables(
        getMatchingGlobalEnvDefinitionsForCollections(
            collections,
            variable.name,
            hasMultipleBrunoWorkspaces(collections),
        ),
        { isGlobal: true },
    );
}

function getContentForEnvVariables(
    { variable }: VariableRelatedFunction,
    collections: JsFileInContextRootRequest["collections"],
    { showCollectionNames }: { showCollectionNames: boolean },
) {
    return getHoverContentForStaticEnvVariables(
        getMatchingEnvDefinitionsForCollections(
            collections,
            variable.name,
            showCollectionNames,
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
