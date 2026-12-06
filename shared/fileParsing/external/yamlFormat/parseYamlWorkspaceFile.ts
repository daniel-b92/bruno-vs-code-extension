import { isDocument, parseDocument } from "yaml";

/** The value of `info.type` in the `workspace.yml` of a Bruno workspace. It is deliberately not part of `FileInfoType`, since that is only used for collection files. */
export const WORKSPACE_INFO_TYPE = "workspace";

export const WORKSPACE_FILE_NAME = "workspace.yml";

export interface ParsedYamlWorkspaceFile {
    /** The `info.name` of the workspace (if it is set). */
    name?: string;
    /** The values of `collections[].path` as written in the file (relative to the workspace folder or absolute). */
    collectionPaths: string[];
}

/**
 * Parses the `workspace.yml` file of a Bruno workspace.
 *
 * @returns `undefined` if the content is not the file of a workspace (e.g. a different `info.type` or invalid yaml).
 */
export function parseYamlWorkspaceFile(
    content: string,
): ParsedYamlWorkspaceFile | undefined {
    const data = toPlainObject(parseDocument(content));
    const info = toPlainObject(data?.info);

    if (info?.type !== WORKSPACE_INFO_TYPE) {
        return undefined;
    }

    return {
        name: typeof info.name == "string" ? info.name : undefined,
        collectionPaths: (Array.isArray(data?.collections)
            ? (data.collections as unknown[])
            : []
        ).flatMap((collection) => {
            const path = toPlainObject(collection)?.path;

            return typeof path == "string" && path.trim() !== "" ? [path] : [];
        }),
    };
}

function toPlainObject(value: unknown): Record<string, unknown> | undefined {
    const plain = isDocument(value) ? value.toJS() : value;

    return typeof plain == "object" && plain !== null && !Array.isArray(plain)
        ? (plain as Record<string, unknown>)
        : undefined;
}
