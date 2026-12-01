import { BrunoVariableType } from "@global_shared";
import { LanguageFeatureBaseRequest, TypedCollection } from "../../shared";
import { getMatchingStaticScriptVariableReferences } from "../../shared/variables/getMatchingStaticScriptVariableReferences";

/**
 * Returns the collection variables that are defined in the collection settings (pre-request vars).
 *
 * A JS file can be required from the scripts of any item within the collection, so the execution order of its code is not known.
 * Therefore, only the static definitions are considered, but no dynamic references from other files (e.g. `bru.setCollectionVar` calls).
 */
export function getStaticCollectionVariableDefinitions(
    { filePath }: Pick<LanguageFeatureBaseRequest, "filePath">,
    collection: TypedCollection,
    variableNameForFiltering?: string,
) {
    const definitions = getMatchingStaticScriptVariableReferences(
        { request: { filePath }, file: { collection, allSections: [] } },
        BrunoVariableType.Collection,
    );

    return variableNameForFiltering == undefined
        ? definitions
        : definitions.filter(
              ({
                  mostRelevantReference: {
                      reference: { variableName },
                  },
              }) => variableName == variableNameForFiltering,
          );
}
