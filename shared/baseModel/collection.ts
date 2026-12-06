import { basename } from "path";
import {
    BrunoEnvironmentFile,
    CollectionData,
    CollectionFormat,
    CollectionDirectory,
    CollectionItem,
    getFileExtensionForFormat,
    isEnvironmentFile,
    isPathEqualOrDescendant,
    normalizePath,
    ProcessEnvFile,
} from "..";

export class Collection<T> {
    constructor(
        private rootFolderItem: CollectionDirectory,
        rootFolderAdditionalData: T,
        private additionalContextRoots: string[],
        private format: CollectionFormat,
    ) {
        this.testData.push({
            item: rootFolderItem,
            additionalData: rootFolderAdditionalData,
        });
    }

    private testData: CollectionData<T>[] = [];
    private processEnvFile: ProcessEnvFile | undefined = undefined;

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
        return this.testData.find(
            ({ item }) => normalizePath(item.getPath()) == normalizePath(path),
        );
    }

    public getAllStoredDataForCollection() {
        return this.testData.slice();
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
        const environments = this.getEnvironments();
        const chain: string[] = [];
        const visited = new Set<string>([environmentName]);

        let currentEnvironmentName = environmentName;

        for (;;) {
            const extendsName = environments
                .find(
                    ({ environmentName: name }) =>
                        name == currentEnvironmentName,
                )
                ?.item.getExtends();

            if (extendsName == undefined || visited.has(extendsName)) {
                break;
            }

            chain.push(extendsName);
            visited.add(extendsName);
            currentEnvironmentName = extendsName;
        }

        return chain;
    }

    public getEnvironmentsExtending(environmentName: string): string[] {
        return this.getEnvironments()
            .filter(({ item }) => item.getExtends() == environmentName)
            .map(({ environmentName: name }) => name);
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

    public addItem(data: CollectionData<T>) {
        this.testData.push(data);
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
            const descendantsToRemove = this.testData.filter(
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
        const itemIndex = this.testData.findIndex(
            ({ item: registered }) =>
                normalizePath(registered.getPath()) == normalizePath(itemPath),
        );

        if (itemIndex != -1) {
            this.testData.splice(itemIndex, 1);
            return true;
        } else {
            return false;
        }
    }
}
