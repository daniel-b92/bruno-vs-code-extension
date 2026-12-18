import { getDefaultLogger } from "../getDefaultLogger";
import {
    LanguageRequestWithTestEnvironmentInfo,
    TypedCollectionItemProvider,
} from "../interfaces";
import {
    CompletionOrHoverRequest,
    LanguageFeatureSettings,
} from "./fileTypeLanguageFeatures";

/** Returns `undefined` if the file is not part of a collection. */
export async function toLanguageRequestWithTestEnvironmentInfo(
    { baseRequest, collection }: CompletionOrHoverRequest,
    itemProvider: TypedCollectionItemProvider,
    settings: LanguageFeatureSettings,
): Promise<LanguageRequestWithTestEnvironmentInfo | undefined> {
    return collection
        ? {
              baseRequest,
              itemProvider,
              collection,
              configuredEnvironmentName:
                  await settings.getConfiguredTestEnvironment(collection),
              logger: getDefaultLogger(),
          }
        : undefined;
}
