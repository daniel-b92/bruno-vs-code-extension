import { BrunoVariableType, Logger } from "@global_shared";
import {
    getHoverContentForStaticEnvVariables,
    JsFileInContextRootRequest,
    LanguageRequestWithTestEnvironmentInfo,
} from "../../shared";
import { getContentForStaticScriptVarsReferences } from "../../shared/variables/getHoverForBrunoVariable";
import { getVariableRelatedFunctionForRequest } from "../shared/getVariableRelatedFunctionForRequest";
import { getMatchingEnvDefinitionsForCollections } from "../shared/getMatchingEnvDefinitionsForCollections";
import { getStaticCollectionVariableDefinitions } from "../shared/getStaticCollectionVariableDefinitions";
import { Hover } from "vscode-languageserver";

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
        [BrunoVariableType.Environment, BrunoVariableType.Collection],
    );

    if (variableRelatedFunction == undefined) {
        return undefined;
    }
    if (baseRequest.token.isCancellationRequested) {
        addLogEntryForCancellation(logger);
        return undefined;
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
        [BrunoVariableType.Environment],
    );

    if (variableRelatedFunction == undefined) {
        return undefined;
    }
    if (baseRequest.token.isCancellationRequested) {
        addLogEntryForCancellation(logger);
        return undefined;
    }

    return toHover(
        getContentForEnvVariables(variableRelatedFunction, collections, {
            showCollectionNames: true,
        }),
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
