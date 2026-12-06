import { resolve } from "path";
import { getFileContent, parseDotEnvKeys, ProcessEnvFile } from "../..";

export const PROCESS_ENV_FILE_NAME = ".env";

/**
 * Reads the keys of the `.env` file in the given directory (the root directory of a collection or the folder of a Bruno workspace).
 * Bruno only uses a file with exactly this name in these directories for `process.env`.
 *
 * @returns `undefined` if the file does not exist or cannot be read.
 */
export async function readProcessEnvFile(
    directory: string,
): Promise<ProcessEnvFile | undefined> {
    const path = resolve(directory, PROCESS_ENV_FILE_NAME);
    const content = await getFileContent(path);

    return content === undefined
        ? undefined
        : { path, variables: parseDotEnvKeys(content) };
}
