import {
    BrunoFileType,
    getYamlKeyInfoAtPosition,
    isBrunoFileType,
    isCodeSection,
    parseFolderSettingsFile,
    parseRequestFile,
    parseYamlDocument,
    Range,
    TextDocumentHelper,
} from "@global_shared";
import { Document } from "yaml";
import { Hover } from "vscode-languageserver";
import {
    LanguageFeatureBaseRequest,
    LanguageRequestWithTestEnvironmentInfo,
} from "../../shared";
import { getHoverForExistingTag } from "../../shared/getHoverForExistingTag";
import { getHoverForVariableInCodeSection } from "../../shared/variables/getHoverForVariableInCodeSection";
import { getHoverForVariableInNonCodeSection } from "../../shared/variables/getHoverForVariableInNonCodeSection";
import { getHoverForYamlKey } from "./getHoverForYamlKey";
import { getHoverForInheritedAuthInYaml } from "./getHoverForInheritedAuthInYaml";
import { getYamlFileTypeForEditorContent } from "../shared/getYamlFileTypeForEditorContent";
import { getVariableSectionRequest } from "../shared/getVariableSectionRequest";

export function handleHoverRequest({
    baseRequest,
    itemProvider,
    collection,
    configuredEnvironmentName,
    logger,
}: LanguageRequestWithTestEnvironmentInfo): Hover | undefined {
    const { documentHelper, filePath } = baseRequest;
    const cachedItemType = collection
        .getStoredDataForPath(filePath)
        ?.item.getItemType();

    if (!cachedItemType || !isBrunoFileType(cachedItemType)) {
        return undefined;
    }

    const parsed = parseYamlDocument(documentHelper.getText());
    const itemType = getYamlFileTypeForEditorContent(
        cachedItemType,
        documentHelper.getText(),
        parsed.document,
    );

    if (
        itemType == BrunoFileType.RequestFile ||
        itemType == BrunoFileType.FolderSettingsFile
    ) {
        const { info, auths } = getTagsAndAuths(
            documentHelper,
            itemType,
            parsed.document,
        );
        const hover =
            getHoverForTag(
                { baseRequest, itemProvider, collection },
                info?.properties.tags?.value ?? [],
            ) ??
            getHoverForInheritedAuthInYaml(
                { baseRequest, collection },
                itemType,
                auths,
            );

        if (hover) {
            return hover;
        }
    }

    const variableRequest = getVariableSectionRequest(
        baseRequest,
        collection,
        itemType,
        logger,
        parsed,
    );

    const variableHover = variableRequest
        ? isCodeSection(variableRequest.file.sectionContainingPosition.kind)
            ? getHoverForVariableInCodeSection(
                  variableRequest,
                  configuredEnvironmentName,
              )
            : getHoverForVariableInNonCodeSection(
                  variableRequest,
                  configuredEnvironmentName,
              )
        : undefined;

    return (
        variableHover ?? getHoverForKey(baseRequest, itemType, parsed.document)
    );
}

function getHoverForKey(
    { documentHelper, position }: LanguageFeatureBaseRequest,
    fileType: BrunoFileType,
    parsedDocument: Document,
) {
    const keyAtPosition = getYamlKeyInfoAtPosition({
        docHelper: documentHelper,
        fileType,
        position,
        parsedDocument,
    });

    return keyAtPosition
        ? getHoverForYamlKey(keyAtPosition.keyInfo, keyAtPosition.keyRange)
        : undefined;
}

function getTagsAndAuths(
    documentHelper: TextDocumentHelper,
    itemType: BrunoFileType.RequestFile | BrunoFileType.FolderSettingsFile,
    parsedDocument: Document,
) {
    const parsingOptions = { continueOnSyntaxErrors: true, parsedDocument };

    if (itemType == BrunoFileType.RequestFile) {
        const properties = parseRequestFile(documentHelper, parsingOptions)
            .result?.properties;

        return {
            info: properties?.info,
            auths: [
                properties?.http,
                properties?.graphql,
                properties?.websocket,
            ].map((section) => section?.properties.auth),
        };
    }

    const properties = parseFolderSettingsFile(documentHelper, parsingOptions)
        .result?.properties;

    return {
        info: properties?.info,
        auths: [properties?.request?.properties.auth],
    };
}

function getHoverForTag(
    {
        baseRequest: { documentHelper, filePath, position },
        itemProvider,
        collection,
    }: Pick<
        LanguageRequestWithTestEnvironmentInfo,
        "baseRequest" | "itemProvider" | "collection"
    >,
    tags: { value: string; range: Range }[],
) {
    const tagAtPosition = tags.find(({ range }) => range.contains(position));

    if (!tagAtPosition) {
        return undefined;
    }

    return getHoverForExistingTag(
        tagAtPosition.value,
        filePath,
        documentHelper,
        {
            itemProvider,
            collection,
        },
    );
}
