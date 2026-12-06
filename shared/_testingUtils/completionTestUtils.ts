import { CompletionItem } from "vscode-languageserver";

/** Returns the markdown or plain text of the documentation of the completion item (or an empty string, if there is none). */
export function getDocumentation(item?: Pick<CompletionItem, "documentation">) {
    const { documentation } = item ?? {};

    return typeof documentation == "string"
        ? documentation
        : (documentation?.value ?? "");
}
