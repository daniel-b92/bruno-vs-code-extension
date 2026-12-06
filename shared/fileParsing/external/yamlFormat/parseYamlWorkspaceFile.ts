import { Document, isDocument, parseDocument } from "yaml";

/** The value of `info.type` in the `workspace.yml` of a Bruno workspace. It is deliberately not part of `FileInfoType`, since that is only used for collection files. */
export const WORKSPACE_INFO_TYPE = "workspace";

export const WORKSPACE_FILE_NAME = "workspace.yml";

export interface ParsedYamlWorkspaceFile {
    /** The `info.name` of the workspace. */
    name: string;
    /** The values of `collections[].path` as written in the file (relative to the workspace folder or absolute). */
    collectionPaths: string[];
}

/**
 * Parses the `workspace.yml` file of a Bruno workspace.
 *
 * @returns `undefined` if the content is not the file of a workspace (e.g. a different `info.type`, invalid yaml or no `info.name`, since Bruno does not accept such a file either).
 */
export function parseYamlWorkspaceFile(
    content: string,
): ParsedYamlWorkspaceFile | undefined {
    const document = parseDocument(content);

    // Bruno does not treat a folder with a syntactically invalid `workspace.yml` (e.g. with duplicate keys) as a workspace.
    if (document.errors.length > 0) {
        return undefined;
    }

    const data = toPlainObject(document);
    const info = toPlainObject(data?.info);

    if (
        info?.type !== WORKSPACE_INFO_TYPE ||
        typeof info.name != "string" ||
        info.name.trim() === ""
    ) {
        return undefined;
    }

    return {
        name: info.name,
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
    const plain = isDocument(value) ? toJsSafely(value) : value;

    return typeof plain == "object" && plain !== null && !Array.isArray(plain)
        ? (plain as Record<string, unknown>)
        : undefined;
}

/** Converting a document can still throw for valid yaml, e.g. for an alias without an anchor. */
function toJsSafely(document: Document) {
    try {
        return document.toJS();
    } catch {
        return undefined;
    }
}
