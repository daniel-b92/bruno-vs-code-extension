import {
    CodeAction,
    CompletionItem,
    Diagnostic,
    Hover,
    TextEdit,
} from "vscode-languageserver";
import { TextDocument } from "vscode-languageserver-textdocument";
import { LanguageFeatureBaseRequest, TypedCollection } from "../interfaces";

/**
 * The language features of one file type (e.g. `.bru` files, `.yml` files or `.js` files).
 *
 * All methods are required, so that a new language feature cannot be forgotten for one of the file types.
 * A feature that a file type doesn't support gets an explicit empty implementation (e.g. diagnostics for JS files).
 *
 * The steps that are the same for all file types (e.g. loading the cache and looking up the collection) are done by the caller.
 * The implementation of a file type is created once, together with everything that it needs from the server (e.g. the item provider).
 */
export interface FileTypeLanguageFeatures {
    getDiagnostics(request: DiagnosticsRequest): Promise<Diagnostic[]>;

    /** `undefined` if there are no completions for the request (which is different from an empty list for some clients). */
    getCompletions(
        request: CompletionOrHoverRequest,
    ): Promise<CompletionItem[] | undefined>;

    getHover(request: CompletionOrHoverRequest): Promise<Hover | undefined>;

    getCodeActions(request: CodeActionRequest): Promise<CodeAction[]>;

    /** `undefined` if the file can't be formatted. */
    format(request: FormattingRequest): Promise<TextEdit[] | undefined>;

    getEditsOnWillSave(request: WillSaveRequest): Promise<TextEdit[]>;

    dispose(): void;
}

/** Everything that the language features need from the server and that is not specific to a file type. */
export interface LanguageFeatureSettings {
    /** The environment that is configured for test runs of the collection. */
    getConfiguredTestEnvironment(
        collection: TypedCollection,
    ): Promise<string | undefined>;

    /** Whether the user has enabled prefixing the names of items with their sequence (`bru-as-code.prefixNamesWithSequence`). */
    isPrefixingNamesWithSequenceEnabled(): Promise<boolean>;
}

interface FileRequest {
    filePath: string;
    /** The collection that contains the file. It is `undefined` for files outside of any collection (e.g. JS files that are only within an additional context root). */
    collection: TypedCollection | undefined;
}

export interface DiagnosticsRequest extends FileRequest {
    content: string;
}

export interface CompletionOrHoverRequest {
    baseRequest: LanguageFeatureBaseRequest;
    collection: TypedCollection | undefined;
}

export interface CodeActionRequest extends FileRequest {
    uri: string;
    fileContent: string;
    /** The diagnostics at the requested range. */
    diagnostics: Diagnostic[];
}

export interface FormattingRequest extends FileRequest {
    document: TextDocument;
}

export interface WillSaveRequest extends FileRequest {
    /** The content that is about to be saved. */
    content: string;
    /** Reads the content of the last save (the file on disk). It is `undefined` if the file can't be read. */
    readLastSavedContent(): Promise<string | undefined>;
}
