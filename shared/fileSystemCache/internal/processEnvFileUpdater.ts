import { Collection } from "../..";
import { basename, dirname, join } from "path";
import { LatestReadTracker } from "./latestReadTracker";
import {
    PROCESS_ENV_FILE_NAME,
    readProcessEnvFile,
} from "./readProcessEnvFile";

/** Keeps the data of the `.env` files of the collections up to date. */
export class ProcessEnvFileUpdater {
    private readTracker = new LatestReadTracker();

    public isProcessEnvFilePath<T>(collection: Collection<T>, path: string) {
        return (
            basename(path) == PROCESS_ENV_FILE_NAME &&
            collection.isRootDirectory(dirname(path))
        );
    }

    /** Reads the `.env` file of the collection. If it was called again in the meantime, the result is discarded. */
    public async updateProcessEnvFile<T>(collection: Collection<T>) {
        await this.readTracker.readLatest(
            join(collection.getRootDirectory(), PROCESS_ENV_FILE_NAME),
            () => readProcessEnvFile(collection.getRootDirectory()),
            (file) => collection.setProcessEnvFile(file),
        );
    }
}
