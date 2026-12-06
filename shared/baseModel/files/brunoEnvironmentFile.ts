import { Range } from "../../fileSystem/range";
import { BrunoFileType, CollectionItem } from "../interfaces";

export class BrunoEnvironmentFile implements CollectionItem {
    constructor(
        private readonly path: string,
        private variables: {
            key: string;
            keyRange: Range;
            /** Empty for secret variables. */
            value: string;
            valueRange: Range;
            /** Secret variables are only known by name, their values are never stored. */
            secret?: true;
        }[],
        private readonly extendsEnvironmentName?: string,
    ) {}

    public getPath() {
        return this.path;
    }

    public getVariables() {
        return this.variables?.slice();
    }

    public getExtends() {
        return this.extendsEnvironmentName;
    }

    public isFile() {
        return true;
    }

    public getItemType() {
        return BrunoFileType.EnvironmentFile;
    }
}
