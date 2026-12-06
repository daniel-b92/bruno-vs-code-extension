import { dirname, join } from "path";
import {
    getFileExtensionForFormat,
    CollectionFormat,
    normalizePath,
    WORKSPACE_FILE_NAME,
} from "../../..";
import { PROCESS_ENV_FILE_NAME } from "../readProcessEnvFile";

export const GLOBAL_ENVIRONMENTS_FOLDER_NAME = "environments";

export enum BrunoWorkspacePathKind {
    WorkspaceFile = "WorkspaceFile",
    ProcessEnvFile = "ProcessEnvFile",
    EnvironmentsFolder = "EnvironmentsFolder",
    GlobalEnvironmentFile = "GlobalEnvironmentFile",
}

/**
 * Determines whether the path is one of the few paths of a Bruno workspace that are relevant for the extension (and therefore watched).
 * Everything else in the workspace folder (e.g. the collections) is not.
 */
export function getBrunoWorkspacePathKind(
    workspaceRoot: string,
    path: string,
): BrunoWorkspacePathKind | undefined {
    const isSame = (a: string, b: string) =>
        normalizePath(a) == normalizePath(b);
    const environmentsFolder = join(
        workspaceRoot,
        GLOBAL_ENVIRONMENTS_FOLDER_NAME,
    );

    if (isSame(path, join(workspaceRoot, WORKSPACE_FILE_NAME))) {
        return BrunoWorkspacePathKind.WorkspaceFile;
    }
    if (isSame(path, join(workspaceRoot, PROCESS_ENV_FILE_NAME))) {
        return BrunoWorkspacePathKind.ProcessEnvFile;
    }
    if (isSame(path, environmentsFolder)) {
        return BrunoWorkspacePathKind.EnvironmentsFolder;
    }
    if (
        isSame(dirname(path), environmentsFolder) &&
        path.endsWith(getFileExtensionForFormat(CollectionFormat.Yaml))
    ) {
        return BrunoWorkspacePathKind.GlobalEnvironmentFile;
    }

    return undefined;
}
