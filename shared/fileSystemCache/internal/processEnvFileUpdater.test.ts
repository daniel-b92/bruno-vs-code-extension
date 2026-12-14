import { afterEach, describe, expect, it, jest } from "@jest/globals";
import { join } from "path";
import { CollectionFormat } from "../..";
import {
    createCollectionWithEnvironments,
    useTemporaryDirectories,
    writeFilesSync,
} from "../../_testingUtils";
import { ProcessEnvFileUpdater } from "./processEnvFileUpdater";
import * as processEnvFileReading from "./readProcessEnvFile";

describe("ProcessEnvFileUpdater", () => {
    const createTemporaryDirectory = useTemporaryDirectories();

    afterEach(() => {
        jest.restoreAllMocks();
    });

    it("recognizes only the '.env' file in the root directory of the collection", async () => {
        const root = await createTemporaryDirectory();
        const collection = createCollection(root);
        const updater = new ProcessEnvFileUpdater();

        expect(
            updater.isProcessEnvFilePath(collection, join(root, ".env")),
        ).toBe(true);
        expect(
            updater.isProcessEnvFilePath(
                collection,
                join(root, "folder", ".env"),
            ),
        ).toBe(false);
        expect(
            updater.isProcessEnvFilePath(collection, join(root, ".env.local")),
        ).toBe(false);
    });

    it("does not apply a read that was started earlier but finished later", async () => {
        const root = await createTemporaryDirectory({ ".env": "OLD=1\n" });
        const collection = createCollection(root);
        const updater = new ProcessEnvFileUpdater();
        const { readProcessEnvFile } = processEnvFileReading;
        let firstReadHasReadFile = () => {};
        const fileWasReadByFirstRead = new Promise<void>(
            (resolve) => (firstReadHasReadFile = resolve),
        );
        let finishFirstRead = () => {};
        const firstReadMayFinish = new Promise<void>(
            (resolve) => (finishFirstRead = resolve),
        );
        jest.spyOn(
            processEnvFileReading,
            "readProcessEnvFile",
        ).mockImplementationOnce(async (directory) => {
            const file = await readProcessEnvFile(directory);
            firstReadHasReadFile();
            await firstReadMayFinish;
            return file;
        });

        const firstUpdate = updater.updateProcessEnvFile(collection);
        // Otherwise, the first read could already see the new content.
        await fileWasReadByFirstRead;
        writeFilesSync(root, { ".env": "NEW=1\n" });
        await updater.updateProcessEnvFile(collection);
        finishFirstRead();
        await firstUpdate;

        expect(
            collection.getProcessEnvFile()?.variables.map(({ key }) => key),
        ).toEqual(["NEW"]);
    });
});

function createCollection(rootDirectory: string) {
    return createCollectionWithEnvironments(
        [],
        CollectionFormat.Bru,
        rootDirectory,
    );
}
