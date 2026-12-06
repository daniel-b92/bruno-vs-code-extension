import { relative, dirname } from "path";
import { pathToFileURL } from "url";
import { Hover } from "vscode-languageserver";
import { wrapInCodeSpan } from "../../markdown/wrapInCodeSpan";
import {
    CollectionWithProcessEnvFiles,
    getProcessEnvKeysForCollections,
} from "./getProcessEnvKeysForCollections";

/**
 * Returns `undefined` if the key is not defined in the `.env` file of any of the given collections or of their Bruno workspaces.
 * The value is never part of the hover, since `.env` files usually contain secrets.
 */
export function getHoverForProcessEnvVariable(
    collections: (CollectionWithProcessEnvFiles & {
        /** If set, the name is shown for each `.env` file of the collection. */
        collectionName?: string;
    })[],
    key: string,
    sourceFilePath: string,
): Hover | undefined {
    const match = getProcessEnvKeysForCollections(collections).find(
        ({ key: existingKey }) => existingKey == key,
    );

    if (!match) {
        return undefined;
    }

    const files = match.sources.map(
        ({ envFilePath, collectionName, brunoWorkspaceName }) =>
            `[${wrapInCodeSpan(relative(dirname(sourceFilePath), envFilePath))}](${pathToFileURL(envFilePath).href})${getSourceLabel(collectionName, brunoWorkspaceName)}`,
    );

    return {
        contents: {
            kind: "markdown",
            value: [
                `**Process environment variable** ${wrapInCodeSpan(key)}`,
                `Defined in ${files.join(", ")}`,
            ].join("\n\n"),
        },
    };
}

function getSourceLabel(
    collectionName: string | undefined,
    brunoWorkspaceName: string | undefined,
) {
    if (brunoWorkspaceName !== undefined) {
        return ` (workspace ${wrapInCodeSpan(brunoWorkspaceName)})`;
    }

    return collectionName === undefined
        ? ""
        : ` (collection ${wrapInCodeSpan(collectionName)})`;
}
