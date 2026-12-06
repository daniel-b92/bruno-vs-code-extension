import { dirname } from "path";
import { normalizePath } from "../..";

/**
 * Asynchronous reads of the same file can finish in a different order than they were started.
 * Only the result of the latest read per file may be applied.
 *
 * The keys are file paths, so use one tracker per kind of owner (e.g. collections and Bruno workspaces).
 * Otherwise, reads of the same file for different owners would cancel each other.
 */
export class LatestReadTracker {
    private counters = new Map<string, number>();

    /** Reads the file and applies the result, unless a newer read (or invalidation) for the same key happened in the meantime. */
    public async readLatest<T>(
        key: string,
        read: () => Promise<T>,
        apply: (result: T) => void,
    ) {
        const normalizedKey = normalizePath(key);
        const readId = this.startNewRead(normalizedKey);

        const result = await read();

        if (this.counters.get(normalizedKey) == readId) {
            apply(result);
        }
    }

    /** Discards the results of reads of the file that are still running, e.g. because the file was deleted. */
    public invalidate(key: string) {
        this.startNewRead(normalizePath(key));
    }

    /** Like `invalidate`, for all files directly within the directory. */
    public invalidateFilesIn(directory: string) {
        const normalizedDirectory = normalizePath(directory);

        for (const key of [...this.counters.keys()]) {
            if (normalizePath(dirname(key)) == normalizedDirectory) {
                this.startNewRead(key);
            }
        }
    }

    private startNewRead(normalizedKey: string) {
        const readId = (this.counters.get(normalizedKey) ?? 0) + 1;
        this.counters.set(normalizedKey, readId);

        return readId;
    }
}
