import { resolve } from "path";
import { getFileContent, parseDotEnvKeys, ProcessEnvFile } from "../..";

export const PROCESS_ENV_FILE_NAME = ".env";

/**
 * Reads the keys of the `.env` file in the given collection root directory.
 * Bruno only uses a file with exactly this name in the root directory for `process.env`.
 *
 * @returns `undefined` if the file does not exist or cannot be read.
 */
export async function readProcessEnvFile(
    collectionRootDirectory: string,
): Promise<ProcessEnvFile | undefined> {
    const path = resolve(collectionRootDirectory, PROCESS_ENV_FILE_NAME);
    const content = await getFileContent(path);

    return content === undefined
        ? undefined
        : { path, variables: parseDotEnvKeys(content) };
}
