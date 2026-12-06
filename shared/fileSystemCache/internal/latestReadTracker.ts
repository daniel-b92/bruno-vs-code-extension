import { normalizePath } from "../..";

/**
 * Asynchronous reads of the same file can finish in a different order than they were started.
 * Only the result of the latest read per file may be applied.
 */
export class LatestReadTracker {
    private counters = new Map<string, number>();

    /** Reads the file and applies the result, unless a newer read for the same key was started in the meantime. */
    public async readLatest<T>(
        key: string,
        read: () => Promise<T>,
        apply: (result: T) => void,
    ) {
        const normalizedKey = normalizePath(key);
        const readId = (this.counters.get(normalizedKey) ?? 0) + 1;
        this.counters.set(normalizedKey, readId);

        const result = await read();

        if (this.counters.get(normalizedKey) == readId) {
            apply(result);
        }
    }
}
