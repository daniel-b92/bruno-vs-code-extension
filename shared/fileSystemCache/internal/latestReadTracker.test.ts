import { describe, expect, it } from "@jest/globals";
import { LatestReadTracker } from "./latestReadTracker";

describe("LatestReadTracker", () => {
    it("should only apply the result of the latest read", async () => {
        const tracker = new LatestReadTracker();
        const applied: string[] = [];
        const first = createDeferred<string>();
        const second = createDeferred<string>();

        const firstRead = tracker.readLatest("/a/file", first.get, (r) =>
            applied.push(r),
        );
        const secondRead = tracker.readLatest("/a/file", second.get, (r) =>
            applied.push(r),
        );
        second.resolve("second");
        first.resolve("first");
        await Promise.all([firstRead, secondRead]);

        expect(applied).toEqual(["second"]);
    });

    it("should apply results of different files independently", async () => {
        const tracker = new LatestReadTracker();
        const applied: string[] = [];

        await Promise.all([
            tracker.readLatest(
                "/a/one",
                async () => "one",
                applied.push.bind(applied),
            ),
            tracker.readLatest(
                "/a/two",
                async () => "two",
                applied.push.bind(applied),
            ),
        ]);

        expect(applied.sort()).toEqual(["one", "two"]);
    });

    it("should discard a running read after the file was invalidated", async () => {
        const tracker = new LatestReadTracker();
        const applied: string[] = [];
        const read = createDeferred<string>();

        const pending = tracker.readLatest("/a/file", read.get, (r) =>
            applied.push(r),
        );
        tracker.invalidate("/a/file");
        read.resolve("stale");
        await pending;

        expect(applied).toEqual([]);
    });

    it("should discard running reads of all files directly in an invalidated directory only", async () => {
        const tracker = new LatestReadTracker();
        const applied: string[] = [];
        const inFolder = createDeferred<string>();
        const inSibling = createDeferred<string>();

        const pendingInFolder = tracker.readLatest(
            "/a/environments/dev.yml",
            inFolder.get,
            (r) => applied.push(r),
        );
        const pendingInSibling = tracker.readLatest(
            "/a/environments-old/dev.yml",
            inSibling.get,
            (r) => applied.push(r),
        );
        tracker.invalidateFilesIn("/a/environments");
        inFolder.resolve("in folder");
        inSibling.resolve("in sibling");
        await Promise.all([pendingInFolder, pendingInSibling]);

        expect(applied).toEqual(["in sibling"]);
    });

    it("should apply reads that were started after an invalidation", async () => {
        const tracker = new LatestReadTracker();
        const applied: string[] = [];

        tracker.invalidate("/a/file");
        await tracker.readLatest(
            "/a/file",
            async () => "new",
            (r) => applied.push(r),
        );

        expect(applied).toEqual(["new"]);
    });
});

function createDeferred<T>() {
    let resolve: (value: T) => void = () => {};
    const promise = new Promise<T>((res) => {
        resolve = res;
    });

    return { get: () => promise, resolve };
}
