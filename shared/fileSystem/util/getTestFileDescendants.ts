import {
    parseSequenceFromMetaBlock,
    filterAsync,
    getFileExtensionForFormat,
    CollectionFormat,
} from "../..";
import { glob } from "glob";

export async function getTestFileDescendants(directoryPath: string) {
    // The directory is passed as `cwd`, a plain path, so that glob
    // characters in its name (e.g. `[draft]`) are not read as pattern syntax.
    const bruFilePaths = await glob(
        `**/*${getFileExtensionForFormat(CollectionFormat.Bru)}`,
        { cwd: directoryPath, absolute: true },
    );

    return await filterAsync(
        bruFilePaths,
        async (path) => (await parseSequenceFromMetaBlock(path)) != undefined,
    );
}
