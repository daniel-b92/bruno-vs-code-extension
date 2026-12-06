import {
    BrunoVariableType,
    Position,
    getFirstParameterForInbuiltFunctionIfStringLiteral,
    getInbuiltFunctionIdentifiers,
    getInbuiltFunctionReferenceType,
    getInbuiltFunctionVariableType,
} from "@global_shared";
import { LanguageFeatureBaseRequest } from "../../shared";

/**
 * Returns the inbuilt function (e.g. `bru.getEnvVar`), in whose variable name the position is, if the function is for one of the given variable types.
 * Outside of Bruno files, only variables are known that do not depend on the execution order (e.g. no runtime variables).
 */
export function getVariableRelatedFunctionForRequest(
    {
        documentHelper,
        position,
    }: Pick<LanguageFeatureBaseRequest, "documentHelper" | "position">,
    variableTypes: (
        | BrunoVariableType.Environment
        | BrunoVariableType.Global
        | BrunoVariableType.Collection
        | BrunoVariableType.ProcessEnv
        | BrunoVariableType.OAuth2Credential
    )[],
) {
    const found = getFirstParameterForInbuiltFunctionIfStringLiteral({
        relevantContent: {
            asString: documentHelper.getText(),
            startPosition: new Position(0, 0),
        },
        functionsToSearchFor: variableTypes.flatMap((variableType) =>
            getInbuiltFunctionIdentifiers({ variableType }),
        ),
        position,
    });

    return found
        ? {
              ...found,
              type: getInbuiltFunctionReferenceType(found.inbuiltFunction),
              variableType: getInbuiltFunctionVariableType(
                  found.inbuiltFunction,
              ),
          }
        : undefined;
}
