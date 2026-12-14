import { CollectionDirectory } from "../baseModel/collectionDirectory";
import { BrunoRequestFile } from "../baseModel/files/brunoRequestFile";
import { CollectionFormat } from "../baseModel/interfaces";
import { FileChangeType } from "../fileSystem/interfaces";
import { NotificationData } from "../fileSystemCache/external/interfaces";
import { createCollectionWithEnvironments } from "./collectionTestUtils";

export type ChangedData = {
    sequenceChanged: boolean;
    tagsChanged: boolean;
    additionalDataChanged: boolean;
};

/**
 * Paths ending in `.bru` result in a request file, all others in a directory.
 * The changed data is only used for modifications.
 */
export function createNotification(
    path: string,
    updateType: FileChangeType,
    changedData?: ChangedData,
): NotificationData<undefined> {
    const base = {
        collection: createCollectionWithEnvironments([], CollectionFormat.Bru),
        data: {
            item: path.endsWith(".bru")
                ? new BrunoRequestFile(path, 1)
                : new CollectionDirectory(path),
            additionalData: undefined,
        },
    };

    return updateType == FileChangeType.Modified
        ? { ...base, updateType, changedData }
        : { ...base, updateType };
}
