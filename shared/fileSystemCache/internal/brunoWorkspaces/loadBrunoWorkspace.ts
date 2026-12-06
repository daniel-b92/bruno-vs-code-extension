import { readdir } from "fs/promises";
import { join } from "path";
import {
    BrunoWorkspace,
    CollectionFormat,
    getFileExtensionForFormat,
} from "../../..";
import { resolveBrunoWorkspaceCollectionPaths } from "./resolveBrunoWorkspaceCollectionPaths";
import { createGlobalEnvironmentFileInstance } from "../yamlFormat/createYamlCollectionItems";
import { readProcessEnvFile } from "../readProcessEnvFile";
import { FoundBrunoWorkspace } from "./findBrunoWorkspaces";
import { GLOBAL_ENVIRONMENTS_FOLDER_NAME } from "./brunoWorkspacePaths";

/** Creates the Bruno workspace with its global environments and its `.env` file. */
export async function loadBrunoWorkspace({
    rootDirectory,
    name,
    collectionPaths,
}: FoundBrunoWorkspace) {
    const workspace = new BrunoWorkspace(
        rootDirectory,
        name,
        resolveBrunoWorkspaceCollectionPaths(rootDirectory, collectionPaths),
    );

    workspace.setProcessEnvFile(await readProcessEnvFile(rootDirectory));

    const environmentsFolder = join(
        rootDirectory,
        GLOBAL_ENVIRONMENTS_FOLDER_NAME,
    );
    const entries = await readdir(environmentsFolder, {
        withFileTypes: true,
    }).catch(() => []);

    for (const entry of entries) {
        if (
            entry.isFile() &&
            entry.name.endsWith(
                getFileExtensionForFormat(CollectionFormat.Yaml),
            )
        ) {
            const file = await createGlobalEnvironmentFileInstance(
                join(environmentsFolder, entry.name),
            );

            if (file) {
                workspace.setEnvironment(file);
            }
        }
    }

    return workspace;
}
