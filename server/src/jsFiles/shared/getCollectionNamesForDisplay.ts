import { basename } from "path";
import { JsFileInContextRootRequest } from "../../shared";

/** Uses the directory name of each collection, or the full path if multiple collections share the same directory name. */
export function getCollectionNamesForDisplay(
    collections: JsFileInContextRootRequest["collections"],
) {
    const rootDirectories = collections.map(({ collection }) =>
        collection.getRootDirectory(),
    );

    return new Map(
        rootDirectories.map((rootDirectory) => {
            const name = basename(rootDirectory);
            const isAmbiguous =
                rootDirectories.filter((other) => basename(other) == name)
                    .length > 1;

            return [rootDirectory, isAmbiguous ? rootDirectory : name];
        }),
    );
}
