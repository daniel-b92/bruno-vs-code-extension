import {
    BrunoFileType,
    getOAuth2TokenConfigsFromYamlFile,
    getVariableScopeSectionsFromYamlFile,
    Logger,
    ParsedYamlDocument,
    parseYamlDocument,
} from "@global_shared";
import { LanguageFeatureBaseRequest, TypedCollection } from "../../shared";
import { VariableSectionRequest } from "../../shared/variables/interfaces";

/**
 * @param parsedDocument If defined, it is used instead of parsing the document text again.
 * @returns `undefined`, if the position is not within any section that can be handled.
 */
export function getVariableSectionRequest(
    request: LanguageFeatureBaseRequest,
    collection: TypedCollection,
    fileType: BrunoFileType,
    logger?: Logger,
    parsedDocument?: ParsedYamlDocument,
): VariableSectionRequest | undefined {
    const parsed =
        parsedDocument ?? parseYamlDocument(request.documentHelper.getText());
    const allSections = getVariableScopeSectionsFromYamlFile(
        request.documentHelper,
        fileType,
        parsed,
    );
    const sectionContainingPosition = allSections.find(({ range }) =>
        range.contains(request.position),
    );

    return sectionContainingPosition
        ? {
              request,
              file: {
                  collection,
                  allSections,
                  sectionContainingPosition,
                  oAuth2TokenConfigs: getOAuth2TokenConfigsFromYamlFile(
                      request.documentHelper,
                      fileType,
                      parsed,
                  ),
              },
              logger,
          }
        : undefined;
}
