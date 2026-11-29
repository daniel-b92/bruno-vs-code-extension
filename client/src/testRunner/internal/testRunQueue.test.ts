import { describe, it, expect, jest, afterEach } from "@jest/globals";
import { EventEmitter, TestRun, TestRunRequest } from "vscode";
import {
    createFakeTestController,
    createFakeTestItem,
} from "../../_testingUtils";
import { QueuedTest, TestRunQueue } from "./testRunQueue";

describe("TestRunQueue", () => {
    afterEach(() => {
        jest.restoreAllMocks();
    });

    it("starts the first item right away with a run for its file", async () => {
        const { queue, controller, queued } = createQueue();
        const first = queued("first");
        const next = queue.getNextTestThatCanStartRunning([first]);

        queue.addToQueue(first);

        const { queuedTest, run } = await next;
        expect(queuedTest).toBe(first);
        expect(controller.createTestRun).toHaveBeenCalledWith(
            first.request,
            "first.bru",
        );
        expect(run.enqueued).not.toHaveBeenCalled();
    });

    it("marks further items as enqueued in the active run without starting them", async () => {
        const { queue, controller, queued, getRun, getStartedIds } =
            createQueue();

        queue.addToQueue(queued("first"));
        queue.addToQueue(queued("second"));

        expect(controller.createTestRun).toHaveBeenCalledTimes(1);
        expect(getEnqueuedLabels(getRun(0))).toEqual(["/second.bru"]);
        expect(await getStartedIds()).toEqual(["first"]);
    });

    it("starts the items in the order in which they were added", async () => {
        const { queue, queued, getRun, getStartedIds } = createQueue();
        const items = [queued("first"), queued("second"), queued("third")];
        items.forEach((item) => queue.addToQueue(item));

        queue.removeItemsFromQueue([items[0]]);

        expect(await getStartedIds()).toEqual(["first", "second"]);
        // The items that are still waiting are enqueued in the new run
        expect(getEnqueuedLabels(getRun(1))).toEqual(["/third.bru"]);

        queue.removeItemsFromQueue([items[1]]);

        expect(await getStartedIds()).toEqual(["first", "second", "third"]);
    });

    it("keeps the active run if a waiting item is removed", async () => {
        const { queue, controller, queued, getStartedIds } = createQueue();
        const items = [queued("first"), queued("second"), queued("third")];
        items.forEach((item) => queue.addToQueue(item));

        queue.removeItemsFromQueue([items[1]]);

        expect(controller.createTestRun).toHaveBeenCalledTimes(1);

        queue.removeItemsFromQueue([items[0]]);

        expect(await getStartedIds()).toEqual(["first", "third"]);
    });

    it("starts the next remaining item if the active and a waiting item are removed together", async () => {
        const { queue, queued, getStartedIds } = createQueue();
        const items = [queued("first"), queued("second"), queued("third")];
        items.forEach((item) => queue.addToQueue(item));

        queue.removeItemsFromQueue([items[0], items[1]]);

        expect(await getStartedIds()).toEqual(["first", "third"]);
    });

    it("starts a new item right away after all items have been removed", async () => {
        const { queue, controller, queued, getStartedIds } = createQueue();
        const items = [queued("first"), queued("second")];
        items.forEach((item) => queue.addToQueue(item));

        queue.removeItemsFromQueue(items);

        expect(controller.createTestRun).toHaveBeenCalledTimes(1);

        queue.addToQueue(queued("third"));

        expect(await getStartedIds()).toEqual(["first", "third"]);
    });

    it("only warns if an item to remove is not queued", async () => {
        const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
        const { queue, controller, queued } = createQueue();
        queue.addToQueue(queued("first"));

        queue.removeItemsFromQueue([queued("unknown")]);

        expect(warn).toHaveBeenCalled();
        expect(controller.createTestRun).toHaveBeenCalledTimes(1);
    });
});

function createQueue() {
    const controller = createFakeTestController();
    const queue = new TestRunQueue(controller);
    const startedIds: string[] = [];

    /** Creates an item and records in `startedIds` when it can start running. */
    const queued = (id: string): QueuedTest => {
        const item = {
            id,
            request: {} as TestRunRequest,
            test: createFakeTestItem(`/${id}.bru`),
            abortEmitter: new EventEmitter<void>(),
        };
        void queue
            .getNextTestThatCanStartRunning([item])
            .then(() => startedIds.push(id));

        return item;
    };

    return {
        controller,
        queue,
        queued,
        /** The IDs of the items that were able to start, in that order. */
        getStartedIds: async () => {
            // The promises of the queue are resolved asynchronously.
            await new Promise((resolve) => setImmediate(resolve));
            return startedIds;
        },
        getRun: (index: number) =>
            jest.mocked(controller.createTestRun).mock.results[index]
                .value as TestRun,
    };
}

function getEnqueuedLabels(run: TestRun) {
    return jest.mocked(run.enqueued).mock.calls.map(([item]) => item.label);
}
