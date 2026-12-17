import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    jest,
} from "@jest/globals";
import { FileChangeType, NotificationData } from "../..";
import { createNotification } from "../../_testingUtils";
import { NotificationBatcher } from "./notificationBatcher";

describe("NotificationBatcher", () => {
    beforeEach(() => {
        jest.useFakeTimers();
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    it("sends the notifications that were added within the debounce time as one batch", () => {
        const { batcher, batches } = createBatcher();
        const first = createNotification(
            "/collection/a.bru",
            FileChangeType.Created,
        );
        const second = createNotification(
            "/collection/b.bru",
            FileChangeType.Created,
        );

        batcher.add(first);
        jest.advanceTimersByTime(150);
        batcher.add(second);
        // The new notification restarts the debounce time.
        jest.advanceTimersByTime(150);

        expect(batches).toEqual([]);

        jest.advanceTimersByTime(50);

        expect(batches).toEqual([[first, second]]);
    });

    it("sends notifications that are added after a batch was sent in a new batch", () => {
        const { batcher, batches } = createBatcher();
        const first = createNotification(
            "/collection/a.bru",
            FileChangeType.Created,
        );
        const second = createNotification(
            "/collection/b.bru",
            FileChangeType.Created,
        );

        batcher.add(first);
        jest.advanceTimersByTime(200);
        batcher.add(second);
        jest.advanceTimersByTime(200);

        expect(batches).toEqual([[first], [second]]);
    });

    it("merges notifications of the same type for the same path", () => {
        const { batcher, batches } = createBatcher();

        batcher.add(
            createNotification("/collection/folder", FileChangeType.Modified, {
                sequenceChanged: true,
                tagsChanged: false,
                additionalDataChanged: false,
            }),
        );
        batcher.add(
            createNotification("/collection/folder", FileChangeType.Modified, {
                sequenceChanged: false,
                tagsChanged: true,
                additionalDataChanged: false,
            }),
        );
        jest.advanceTimersByTime(200);

        expect(batches).toHaveLength(1);
        expect(batches[0]).toEqual([
            expect.objectContaining({
                changedData: {
                    sequenceChanged: true,
                    tagsChanged: true,
                    additionalDataChanged: false,
                },
            }),
        ]);
    });

    it("sorts the batch, with the deletion of a path before its creation", () => {
        const { batcher, batches } = createBatcher();
        const creation = createNotification(
            "/collection/b.bru",
            FileChangeType.Created,
        );
        const deletion = createNotification(
            "/collection/b.bru",
            FileChangeType.Deleted,
        );
        const otherCreation = createNotification(
            "/collection/a.bru",
            FileChangeType.Created,
        );

        [creation, deletion, otherCreation].forEach((notification) =>
            batcher.add(notification),
        );
        jest.advanceTimersByTime(200);

        expect(batches).toEqual([[otherCreation, deletion, creation]]);
    });

    it("sends the pending notifications right away when flushed, and only once", () => {
        const { batcher, batches } = createBatcher();
        const first = createNotification(
            "/collection/b.bru",
            FileChangeType.Created,
        );
        const second = createNotification(
            "/collection/a.bru",
            FileChangeType.Created,
        );
        batcher.add(first);
        batcher.add(second);

        batcher.flush();

        expect(batches).toEqual([[second, first]]);

        jest.advanceTimersByTime(1000);
        batcher.flush();

        expect(batches).toHaveLength(1);
    });

    it("sends notifications that are added after a flush in a new batch", () => {
        const { batcher, batches } = createBatcher();
        const first = createNotification(
            "/collection/a.bru",
            FileChangeType.Created,
        );
        const second = createNotification(
            "/collection/b.bru",
            FileChangeType.Created,
        );
        batcher.add(first);
        batcher.flush();

        batcher.add(second);
        jest.advanceTimersByTime(200);

        expect(batches).toEqual([[first], [second]]);
    });

    it("does not send pending notifications after being disposed", () => {
        const { batcher, batches } = createBatcher();

        batcher.add(
            createNotification("/collection/a.bru", FileChangeType.Created),
        );
        batcher.dispose();
        jest.advanceTimersByTime(1000);

        expect(batches).toEqual([]);
    });
});

function createBatcher() {
    const batches: NotificationData<undefined>[][] = [];
    const batcher = new NotificationBatcher<undefined>((batch) =>
        batches.push(batch),
    );

    return { batcher, batches };
}
