import { getSequencesForRequestsAndAppFiles } from "./getSequencesForRequestsAndAppFiles";
import { CollectionModel } from "../../..";

export async function getMaxSequenceForRequestsAndAppFiles<T>(
    itemProvider: CollectionModel<T>,
    directory: string,
) {
    const sequences = await getSequencesForRequestsAndAppFiles(
        itemProvider,
        directory,
    );

    if (sequences.length == 0) {
        return undefined;
    }

    return Math.max(...sequences.map(({ sequence }) => sequence));
}
