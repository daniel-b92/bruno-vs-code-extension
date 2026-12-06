import { basename } from "path";
import {
    BrunoEnvironmentFile,
    CollectionFormat,
    getEnvironmentInheritanceChain,
    getEnvironmentsExtending,
    getFileExtensionForFormat,
    normalizePath,
    ProcessEnvFile,
    ReadonlyBrunoWorkspace,
} from "..";

/**
 * A Bruno workspace (the folder with a `workspace.yml`), not to be confused with the VS Code workspace.
 * It is shared by all collections that it lists, so its data is updated in place.
 */
export class BrunoWorkspace implements ReadonlyBrunoWorkspace {
    constructor(
        private readonly rootDirectory: string,
        private name?: string,
        private collectionRootDirectories: string[] = [],
    ) {}

    private globalEnvironments = new Map<string, BrunoEnvironmentFile>();
    private processEnvFile: ProcessEnvFile | undefined = undefined;

    public getRootDirectory() {
        return this.rootDirectory;
    }

    public getName() {
        return this.name ?? basename(this.rootDirectory);
    }

    public setName(name: string | undefined) {
        this.name = name;
    }

    /** The resolved and normalized root directories of the collections that the workspace lists. */
    public getCollectionRootDirectories() {
        return this.collectionRootDirectories.slice();
    }

    public setCollectionRootDirectories(rootDirectories: string[]) {
        this.collectionRootDirectories = rootDirectories.map((root) =>
            normalizePath(root),
        );
    }

    public getEnvironments() {
        return [...this.globalEnvironments.values()].map((item) => ({
            item,
            environmentName: getGlobalEnvironmentName(item.getPath()),
        }));
    }

    public getEnvironmentInheritanceChain(environmentName: string) {
        return getEnvironmentInheritanceChain(
            this.getEnvironments(),
            environmentName,
        );
    }

    public getEnvironmentsExtending(environmentName: string) {
        return getEnvironmentsExtending(
            this.getEnvironments(),
            environmentName,
        );
    }

    public setEnvironment(file: BrunoEnvironmentFile) {
        this.globalEnvironments.set(normalizePath(file.getPath()), file);
    }

    public removeEnvironment(path: string) {
        return this.globalEnvironments.delete(normalizePath(path));
    }

    public clearEnvironments() {
        this.globalEnvironments.clear();
    }

    /** The `.env` file in the root directory of the workspace (`undefined` if it does not exist). */
    public getProcessEnvFile() {
        return this.processEnvFile
            ? {
                  path: this.processEnvFile.path,
                  variables: this.processEnvFile.variables.slice(),
              }
            : undefined;
    }

    public setProcessEnvFile(file: ProcessEnvFile | undefined) {
        this.processEnvFile = file
            ? { path: file.path, variables: file.variables.slice() }
            : undefined;
    }
}

/** Global environments are always stored in Yaml files, independent of the format of the collections. */
export function getGlobalEnvironmentName(path: string) {
    return basename(path, getFileExtensionForFormat(CollectionFormat.Yaml));
}
