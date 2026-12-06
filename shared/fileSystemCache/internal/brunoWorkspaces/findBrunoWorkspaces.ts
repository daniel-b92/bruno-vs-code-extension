import { dirname } from "path";
import {
    getFileContent,
    globFilesInWorkspaces,
    normalizePath,
    ParsedYamlWorkspaceFile,
    parseYamlWorkspaceFile,
    WORKSPACE_FILE_NAME,
} from "../../..";

export interface FoundBrunoWorkspace extends ParsedYamlWorkspaceFile {
    rootDirectory: string;
}

/**
 * Finds the Bruno workspaces (folders with a valid `workspace.yml`) within the VS Code workspace folders.
 * Workspaces outside of them (e.g. the default workspace in the application data of Bruno) are not considered.
 */
export async function findBrunoWorkspaces(
    workspaceFolders: string[],
): Promise<FoundBrunoWorkspace[]> {
    const filePaths = await globFilesInWorkspaces(
        workspaceFolders,
        WORKSPACE_FILE_NAME,
    );
    const found = new Map<string, FoundBrunoWorkspace>();

    for (const filePath of filePaths) {
        const rootDirectory = dirname(filePath);

        if (found.has(normalizePath(rootDirectory))) {
            continue;
        }

        const content = await getFileContent(filePath);
        const parsed =
            content === undefined ? undefined : parseYamlWorkspaceFile(content);

        if (parsed) {
            found.set(normalizePath(rootDirectory), {
                rootDirectory,
                ...parsed,
            });
        }
    }

    return [...found.values()].sort((a, b) =>
        normalizePath(a.rootDirectory).localeCompare(
            normalizePath(b.rootDirectory),
        ),
    );
}
