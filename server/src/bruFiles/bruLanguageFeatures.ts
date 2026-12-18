import { BrunoFileType, getItemType, isBrunoFileType } from "@global_shared";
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
import { BrunoLangDiagnosticsProvider } from "./diagnostics/brunoLangDiagnosticsProvider";
import { handleCompletionRequest } from "./completions/handleCompletionRequest";
import { handleHoverRequest } from "./hover/handleHoverRequest";
import { handleCodeActionRequest } from "./quickFixes/handleCodeActionRequest";
import { getHandlerForFormatting } from "./formatting/getHandlerForFormatting";
import { runUpdatesOnWillSave } from "./autoUpdates/runUpdatesOnWillSave";

/** The language features for `.bru` files. */
export class BruLanguageFeatures implements FileTypeLanguageFeatures {
    private readonly diagnosticsProvider: BrunoLangDiagnosticsProvider;

    constructor(
        private readonly itemProvider: TypedCollectionItemProvider,
        private readonly settings: LanguageFeatureSettings,
    ) {
        this.diagnosticsProvider = new BrunoLangDiagnosticsProvider(
            itemProvider,
        );
    }

    public async getDiagnostics({
        filePath,
        collection,
        content,
    }: DiagnosticsRequest) {
        const fileType = await getBrunoFileTypeIfExists(collection, filePath);

        if (!fileType) {
            return [];
        }

        return [
            ...this.diagnosticsProvider.getDiagnosticsForBruFile(
                filePath,
                content,
                fileType,
            ),
            ...getSequencePrefixDiagnosticsIfEnabled({
                enabled:
                    await this.settings.isPrefixingNamesWithSequenceEnabled(),
                filePath,
                content,
                fileType,
            }),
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
        const fileType = await getBrunoFileTypeIfExists(collection, filePath);

        if (fileType == undefined) {
            return [];
        }

        return [
            ...getSequencePrefixQuickFixes(diagnostics),
            // The quick fixes for Bru files only exist for assertions, query params and path params, which can only be defined in request files.
            ...(fileType == BrunoFileType.RequestFile
                ? handleCodeActionRequest({ uri, fileContent, diagnostics })
                : []),
        ];
    }

    public async format({ filePath, collection, document }: FormattingRequest) {
        const itemType = collection
            ?.getStoredDataForPath(filePath)
            ?.item.getItemType();

        return itemType
            ? getHandlerForFormatting(document, itemType)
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
            (await getBrunoFileTypeIfExists(collection, filePath)) !=
            BrunoFileType.RequestFile
        ) {
            return [];
        }

        const lastSavedContent = await readLastSavedContent();

        return lastSavedContent === undefined
            ? []
            : runUpdatesOnWillSave(lastSavedContent, content);
    }

    public dispose() {
        this.diagnosticsProvider.dispose();
    }
}

async function getBrunoFileTypeIfExists(
    collection: TypedCollection | undefined,
    filePath: string,
) {
    if (!collection) {
        return undefined;
    }

    const itemType = await getItemType(collection, filePath);
    return itemType && isBrunoFileType(itemType) ? itemType : undefined;
}
