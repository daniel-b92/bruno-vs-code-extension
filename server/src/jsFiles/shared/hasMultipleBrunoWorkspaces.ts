import { normalizePath } from "@global_shared";
import { JsFileInContextRootRequest } from "../../shared";

/** The name of the Bruno workspace is only relevant for the user, if the collections belong to more than one. */
export function hasMultipleBrunoWorkspaces(
    collections: JsFileInContextRootRequest["collections"],
) {
    return (
        new Set(
            collections.flatMap(({ collection }) => {
                const workspace = collection.getBrunoWorkspace();

                return workspace
                    ? [normalizePath(workspace.getRootDirectory())]
                    : [];
            }),
        ).size > 1
    );
}
