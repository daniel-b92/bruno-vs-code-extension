import { basename } from "path";
import {
    BrunoEnvironmentFile,
    BrunoWorkspace,
    getEnvironmentInheritanceChain,
    getEnvironmentsExtending,
    CollectionData,
    CollectionFormat,
    CollectionDirectory,
    CollectionItem,
    getFileExtensionForFormat,
    isEnvironmentFile,
    isPathEqualOrDescendant,
    normalizePath,
    ProcessEnvFile,
    ReadonlyBrunoWorkspace,
} from "..";

export class Collection<T> {
    constructor(
        private rootFolderItem: CollectionDirectory,
        rootFolderAdditionalData: T,
        private additionalContextRoots: string[],
        private format: CollectionFormat,
    ) {
        this.addItem({
            item: rootFolderItem,
            additionalData: rootFolderAdditionalData,
        });
    }

    // Keyed by the normalized item paths, so that items can be looked up without going through all of them.
    private testData = new Map<string, CollectionData<T>>();
    private processEnvFile: ProcessEnvFile | undefined = undefined;
    private brunoWorkspace: BrunoWorkspace | undefined = undefined;

    public getRootDirectory() {
        return this.rootFolderItem.getPath();
    }

    public getFormat() {
        return this.format;
    }

    public isRootDirectory(path: string) {
        return normalizePath(path) == normalizePath(this.getRootDirectory());
    }

    public getCommonAncestorData(...paths: string[]) {
        return this.getAllStoredDataForCollection().filter(({ item }) =>
            paths.every((path) =>
                normalizePath(path).startsWith(normalizePath(item.getPath())),
            ),
        );
    }

    public getStoredDataForPath(path: string) {
        return this.testData.get(normalizePath(path));
    }

    public getAllStoredDataForCollection() {
        return Array.from(this.testData.values());
    }

    public getEnvironments() {
        return this.getAllStoredDataForCollection()
            .filter(({ item }) => isEnvironmentFile(item))
            .map(({ item }) => ({
                item: item as BrunoEnvironmentFile,
                environmentName: basename(
                    item.getPath(),
                    getFileExtensionForFormat(this.format),
                ),
            }));
    }

    public getEnvironmentInheritanceChain(environmentName: string): string[] {
        return getEnvironmentInheritanceChain(
            this.getEnvironments(),
            environmentName,
        );
    }

    public getEnvironmentsExtending(environmentName: string): string[] {
        return getEnvironmentsExtending(
            this.getEnvironments(),
            environmentName,
        );
    }

    public getAdditionalContextRoots() {
        return this.additionalContextRoots.slice();
    }

    public setAdditionalContextRoots(roots: string[]) {
        this.additionalContextRoots = roots.slice();
    }

    /** The `.env` file in the collection root directory (`undefined` if it does not exist). */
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

    /** The Bruno workspace that lists this collection (`undefined` if there is none). It is shared with the other collections of the workspace. */
    public getBrunoWorkspace(): ReadonlyBrunoWorkspace | undefined {
        return this.brunoWorkspace;
    }

    public setBrunoWorkspace(workspace: BrunoWorkspace | undefined) {
        this.brunoWorkspace = workspace;
    }

    /** Replaces an already registered item with the same path. */
    public addItem(data: CollectionData<T>) {
        this.testData.set(normalizePath(data.item.getPath()), data);
    }

    public removeTestItemAndDescendants(item: CollectionItem) {
        if (!this.removeTestItemIfRegistered(item.getPath())) {
            console.warn(
                `Did not find collection item to be removed with path '${item.getPath()}' for collection root directory '${
                    this.rootFolderItem
                }'.`,
            );
            return;
        }

        if (item instanceof CollectionDirectory) {
            const descendantsToRemove =
                this.getAllStoredDataForCollection().filter(
                    ({ item: registered }) =>
                        isPathEqualOrDescendant(
                            registered.getPath(),
                            item.getPath(),
                        ),
                );
            for (const { item: toRemove } of descendantsToRemove) {
                this.removeTestItemIfRegistered(toRemove.getPath());
            }
        }
    }

    public removeTestItemIfRegistered(itemPath: string) {
        return this.testData.delete(normalizePath(itemPath));
    }
}
