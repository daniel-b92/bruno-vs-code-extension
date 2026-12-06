import { relative, dirname } from "path";
import { pathToFileURL } from "url";
import { Hover } from "vscode-languageserver";
import { wrapInCodeSpan } from "../../markdown/wrapInCodeSpan";
import { TypedCollection } from "../..";
import { getProcessEnvKeysForCollections } from "./getProcessEnvKeysForCollections";

/**
 * Returns `undefined` if the key is not defined in the `.env` file of any of the given collections.
 * The value is never part of the hover, since `.env` files usually contain secrets.
 */
export function getHoverForProcessEnvVariable(
    collections: {
        collection: Pick<TypedCollection, "getProcessEnvFile">;
        /** If set, the name is shown for each `.env` file. */
        collectionName?: string;
    }[],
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
        ({ envFilePath, collectionName }) =>
            `[${wrapInCodeSpan(relative(dirname(sourceFilePath), envFilePath))}](${pathToFileURL(envFilePath).href})${collectionName === undefined ? "" : ` (collection ${wrapInCodeSpan(collectionName)})`}`,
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
