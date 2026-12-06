import {
    getProcessEnvVariableReferenceText,
    PROCESS_ENV_PREFIX,
    Range,
} from "@global_shared";
import { CompletionItem, CompletionItemKind } from "vscode-languageserver";
import { VariableSpecificRequestData } from "../../interfaces";
import { GetTextEditForVariableCompletion } from "../mapVariablesToCompletions";
import {
    CollectionWithProcessEnvFiles,
    getProcessEnvKeysForCollections,
    ProcessEnvKeySource,
} from "./getProcessEnvKeysForCollections";

/**
 * Whether the name that was typed in a variable reference (e.g. `{{process.env.AP`) refers to the keys of the `.env` file.
 * Without the trailing dot (`process.env`), the dot is added by the completion.
 */
export function isProcessEnvVariableName(name: string) {
    return (
        name.startsWith(PROCESS_ENV_PREFIX) ||
        name == PROCESS_ENV_PREFIX.slice(0, -1)
    );
}

/**
 * Maps the keys of the `.env` file to completion items for `{{process.env.KEY}}`.
 * They are only offered once `process.env` has been typed, so that they don't flood the list of the collection's variables.
 */
export function mapProcessEnvVariablesToCompletions(
    {
        variable: { name, start, end },
        documentLineBreak,
    }: Pick<VariableSpecificRequestData, "variable" | "documentLineBreak">,
    collection: CollectionWithProcessEnvFiles["collection"],
    getTextEditForCompletion: GetTextEditForVariableCompletion,
    /** Whether the reference is within a single-quoted string, in which a single quote must not be inserted. */
    isInsideSingleQuotedString = false,
): CompletionItem[] {
    if (!isProcessEnvVariableName(name)) {
        return [];
    }

    return getProcessEnvKeysForCollections([{ collection }]).map(
        ({ key, sources }) => ({
            label: getProcessEnvVariableReferenceText(key),
            // The bracket notation (for keys with a dot) must still match what was typed with the dot notation.
            filterText: `${PROCESS_ENV_PREFIX}${key}`,
            labelDetails: { description: getSourcesDescription(sources) },
            kind: CompletionItemKind.Variable,
            sortText: `p_${key}`,
            textEdit: getTextEditForCompletion(
                getProcessEnvVariableReferenceText(
                    key,
                    isInsideSingleQuotedString ? '"' : "'",
                ),
                new Range(start, end),
                documentLineBreak,
            ),
        }),
    );
}

/**
 * Maps the keys of the `.env` files to completion items for the name in `bru.getProcessEnv("KEY")`.
 * Each key is only offered once, even if it is defined in multiple collections.
 */
export function mapProcessEnvKeysToScriptCompletions(
    { variable: { start, end } }: Pick<VariableSpecificRequestData, "variable">,
    collections: CollectionWithProcessEnvFiles[],
): CompletionItem[] {
    return getProcessEnvKeysForCollections(collections).map(
        ({ key, sources }) => {
            return {
                label: key,
                labelDetails: { description: getSourcesDescription(sources) },
                kind: CompletionItemKind.Variable,
                sortText: `p_${key}`,
                textEdit: { newText: key, range: new Range(start, end) },
            };
        },
    );
}

/**
 * `.env` for the file of a collection, `workspace .env` for the file of a Bruno workspace.
 * If the key is defined in both kinds of files, both are named (together with the names of the collections and Bruno workspaces, if they are known).
 */
function getSourcesDescription(sources: ProcessEnvKeySource[]) {
    const collectionSources = sources.filter(
        ({ isBrunoWorkspaceFile }) => !isBrunoWorkspaceFile,
    );
    const workspaceSources = sources.filter(
        ({ isBrunoWorkspaceFile }) => isBrunoWorkspaceFile,
    );
    const collectionNames = collectionSources.flatMap(({ collectionName }) =>
        collectionName === undefined ? [] : [collectionName],
    );
    const workspaceNames = workspaceSources.flatMap(({ brunoWorkspaceName }) =>
        brunoWorkspaceName === undefined ? [] : [brunoWorkspaceName],
    );

    if (collectionSources.length == 0) {
        return workspaceNames.length == 0
            ? "workspace .env"
            : `workspace .env (${workspaceNames.join(", ")})`;
    }

    if (workspaceSources.length > 0) {
        return `.env (${[
            ...(collectionNames.length > 0 ? collectionNames : ["collection"]),
            ...(workspaceNames.length > 0
                ? workspaceNames.map((name) => `workspace ${name}`)
                : ["workspace"]),
        ].join(", ")})`;
    }

    return collectionNames.length == 0
        ? ".env"
        : `.env (${collectionNames.join(", ")})`;
}
