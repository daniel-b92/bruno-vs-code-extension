import { TypedCollectionItemProvider } from "../shared";
import {
    CompletionOrHoverRequest,
    FileTypeLanguageFeatures,
    LanguageFeatureSettings,
} from "../shared/languageFeatures/fileTypeLanguageFeatures";
import { toLanguageRequestWithTestEnvironmentInfo } from "../shared/languageFeatures/toLanguageRequestWithTestEnvironmentInfo";
import {
    handleCompletionRequest,
    handleCompletionRequestForJsFileInContextRoot,
} from "./completionItems/handleCompletionRequest";
import {
    handleHoverRequest,
    handleHoverRequestForJsFileInContextRoot,
} from "./hover/handleHoverRequest";
import { getJsFileInContextRootRequest } from "./shared/getJsFileInContextRootRequest";

/**
 * The language features for `.js` files.
 * Diagnostics, quick fixes, formatting and updates on save are not supported for them.
 */
export class JsLanguageFeatures implements FileTypeLanguageFeatures {
    constructor(
        private readonly itemProvider: TypedCollectionItemProvider,
        private readonly settings: LanguageFeatureSettings,
    ) {}

    public async getCompletions(request: CompletionOrHoverRequest) {
        const params = await toLanguageRequestWithTestEnvironmentInfo(
            request,
            this.itemProvider,
            this.settings,
        );

        if (params) {
            return handleCompletionRequest(params);
        }

        const requestForContextRoot =
            await this.getRequestForContextRoot(request);

        return requestForContextRoot
            ? handleCompletionRequestForJsFileInContextRoot(
                  requestForContextRoot,
              )
            : undefined;
    }

    public async getHover(request: CompletionOrHoverRequest) {
        const params = await toLanguageRequestWithTestEnvironmentInfo(
            request,
            this.itemProvider,
            this.settings,
        );

        if (params) {
            return handleHoverRequest(params);
        }

        const requestForContextRoot =
            await this.getRequestForContextRoot(request);

        return requestForContextRoot
            ? handleHoverRequestForJsFileInContextRoot(requestForContextRoot)
            : undefined;
    }

    public async getDiagnostics() {
        return [];
    }

    public async getCodeActions() {
        return [];
    }

    public async format() {
        return undefined;
    }

    public async getEditsOnWillSave() {
        return [];
    }

    public dispose() {
        // Nothing to dispose.
    }

    /** Is only needed for JS files that are not part of a collection, but within `additionalContextRoots` of at least one collection. */
    private getRequestForContextRoot({
        baseRequest,
    }: CompletionOrHoverRequest) {
        return getJsFileInContextRootRequest(
            this.itemProvider,
            baseRequest,
            (collection) =>
                this.settings.getConfiguredTestEnvironment(collection),
        );
    }
}
