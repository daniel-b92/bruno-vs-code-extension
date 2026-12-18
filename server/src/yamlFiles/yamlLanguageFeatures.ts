import {
    BrunoFileType,
    CollectionFormat,
    doesFileNameMatchCollectionSettingsFile,
    doesFileNameMatchFolderSettingsFileName,
    getItemType,
    isBrunoFileType,
    isInEnvironmentsFolderOfCollection,
    NonBrunoSpecificItemType,
} from "@global_shared";
import { TypedCollection, TypedCollectionItemProvider } from "../shared";
import {
    CodeActionRequest,
    CompletionOrHoverRequest,
    DiagnosticsRequest,
    FileTypeLanguageFeatures,
    FormattingRequest,
    LanguageFeatureSettings,
    WillSaveRequest,
} from "../shared/languageFeatures/fileTypeLanguageFeatures";
import { toLanguageRequestWithTestEnvironmentInfo } from "../shared/languageFeatures/toLanguageRequestWithTestEnvironmentInfo";
import { getSequencePrefixDiagnosticsIfEnabled } from "../shared/diagnostics/sequencePrefix/getSequencePrefixDiagnosticsIfEnabled";
import { getSequencePrefixQuickFixes } from "../shared/diagnostics/sequencePrefix/getSequencePrefixQuickFixes";
import { YamlFormatDiagnosticsProvider } from "./diagnostics/yamlFormatDiagnosticsProvider";
import { getYamlFileTypeForEditorContent } from "./shared/getYamlFileTypeForEditorContent";
import { handleCompletionRequest } from "./completions/handleCompletionRequest";
import { handleHoverRequest } from "./hover/handleHoverRequest";
import { handleCodeActionRequest } from "./quickFixes/handleCodeActionRequest";
import { getHandlerForFormatting } from "./formatting/getHandlerForFormatting";
import { runUpdatesOnWillSave } from "./autoUpdates/runUpdatesOnWillSave";

/** The language features for `.yml` files of collections in the Yaml format. */
export class YamlLanguageFeatures implements FileTypeLanguageFeatures {
    private readonly diagnosticsProvider: YamlFormatDiagnosticsProvider;

    constructor(
        private readonly itemProvider: TypedCollectionItemProvider,
        private readonly settings: LanguageFeatureSettings,
    ) {
        this.diagnosticsProvider = new YamlFormatDiagnosticsProvider(
            itemProvider,
        );
    }

    public async getDiagnostics({
        filePath,
        collection,
        content,
    }: DiagnosticsRequest) {
        const fileType = await getFileTypeForEditorContent(
            collection,
            filePath,
            content,
        );

        if (!fileType) {
            // Not a Bruno file within a registered yaml collection (e.g. a CI config).
            return [];
        }

        return [
            ...this.diagnosticsProvider.getDiagnosticsForYamlFile(
                filePath,
                content,
                fileType,
            ),
            ...(fileType == NonBrunoSpecificItemType.OtherFileType
                ? []
                : getSequencePrefixDiagnosticsIfEnabled({
                      enabled:
                          await this.settings.isPrefixingNamesWithSequenceEnabled(),
                      filePath,
                      content,
                      fileType,
                  }).map((diagnostic) => ({
                      ...diagnostic,
                      source: "Bruno",
                  }))),
        ];
    }

    public async getCompletions(request: CompletionOrHoverRequest) {
        const params = await toLanguageRequestWithTestEnvironmentInfo(
            request,
            this.itemProvider,
            this.settings,
        );

        return params ? handleCompletionRequest(params) : undefined;
    }

    public async getHover(request: CompletionOrHoverRequest) {
        const params = await toLanguageRequestWithTestEnvironmentInfo(
            request,
            this.itemProvider,
            this.settings,
        );

        return params ? handleHoverRequest(params) : undefined;
    }

    public async getCodeActions({
        uri,
        filePath,
        collection,
        fileContent,
        diagnostics,
    }: CodeActionRequest) {
        const fileType = await getFileTypeForEditorContent(
            collection,
            filePath,
            fileContent,
        );

        if (
            fileType == undefined ||
            fileType == NonBrunoSpecificItemType.OtherFileType
        ) {
            return [];
        }

        return [
            ...getSequencePrefixQuickFixes(diagnostics),
            ...handleCodeActionRequest({
                uri,
                fileContent,
                diagnostics,
                fileType,
            }),
        ];
    }

    public async format({ filePath, collection, document }: FormattingRequest) {
        const itemType = collection
            ?.getStoredDataForPath(filePath)
            ?.item.getItemType();

        return itemType
            ? getHandlerForFormatting(
                  document,
                  getYamlFileTypeForEditorContent(itemType, document.getText()),
              )
            : undefined;
    }

    public async getEditsOnWillSave({
        filePath,
        collection,
        content,
        readLastSavedContent,
    }: WillSaveRequest) {
        // Only request files can have query params and path params.
        if (
            (await getFileTypeForEditorContent(
                collection,
                filePath,
                content,
            )) != BrunoFileType.RequestFile
        ) {
            return [];
        }

        const lastSavedContent = await readLastSavedContent();

        return lastSavedContent === undefined
            ? []
            : runUpdatesOnWillSave(lastSavedContent, content);
    }

    public dispose() {
        // The diagnostics provider doesn't hold any resources.
    }
}

async function getFileTypeForEditorContent(
    collection: TypedCollection | undefined,
    filePath: string,
    text: string,
) {
    const cachedType = await getYamlFileTypeIfExists(collection, filePath);

    // The cache can't tell app files and request files apart for Yaml files.
    return cachedType
        ? getYamlFileTypeForEditorContent(cachedType, text)
        : undefined;
}

async function getYamlFileTypeIfExists(
    collection: TypedCollection | undefined,
    filePath: string,
) {
    if (!collection || collection.getFormat() != CollectionFormat.Yaml) {
        return undefined;
    }

    const itemType = await getItemType(collection, filePath);

    if (itemType && isBrunoFileType(itemType)) {
        return itemType;
    }

    // Includes files that are still being written (e.g. with a missing or invalid `info.type`), so that the user is informed that they are not recognized.
    return itemType == NonBrunoSpecificItemType.OtherFileType &&
        !isInEnvironmentsFolderOfCollection(collection, filePath) &&
        !doesFileNameMatchFolderSettingsFileName(
            filePath,
            CollectionFormat.Yaml,
        ) &&
        !doesFileNameMatchCollectionSettingsFile(
            filePath,
            CollectionFormat.Yaml,
        )
        ? NonBrunoSpecificItemType.OtherFileType
        : undefined;
}
