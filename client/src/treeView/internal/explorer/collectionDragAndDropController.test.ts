import { describe, it, expect, jest, afterEach } from "@jest/globals";
import { readdir, readFile } from "fs/promises";
import { join } from "path";
import { CancellationToken, DataTransfer, window, workspace } from "vscode";
import {
    BrunoRequestFile,
    CollectionDirectory,
    CollectionFormat,
    CollectionItem,
    getFileExtensionForFormat,
} from "@global_shared";
import {
    createFolderItem,
    folderSettingsContent,
    requestContent,
    runRequestBlock,
    useTemporaryDirectories,
} from "@global_shared/_testingUtils";
import { DialogOptionLabelEnum } from "@shared";
import {
    applyWorkspaceEdit,
    createExplorerCommandContext,
    mockVsCodeSettings,
} from "../../../_testingUtils";
import { CollectionDragAndDropController } from "./collectionDragAndDropController";
import { getMessageForNameUsedBySibling } from "./validateEnteredName";
import { FolderDropInsertionOption } from "./folderDropInsertionOptionEnum";

describe("CollectionDragAndDropController", () => {
    const createTemporaryDirectory = useTemporaryDirectories();
    const bru = CollectionFormat.Bru;

    afterEach(() => {
        jest.restoreAllMocks();
    });

    describe.each([CollectionFormat.Bru, CollectionFormat.Yaml])(
        "handleDrop for folders with similar paths (%s)",
        (format) => {
            it.each(["users-admin", join("users-admin", "reports")])(
                "moves users into %s",
                async (target) => {
                    const extension = getFileExtensionForFormat(format);
                    const request = `get-user${extension}`;
                    const directory = await createTemporaryDirectory({
                        [join("users", request)]: requestContent(
                            format,
                            "get-user",
                        ),
                        [join(target, `get-admin${extension}`)]: requestContent(
                            format,
                            "get-admin",
                        ),
                    });
                    const { showInformationMessage } = mockDialogsAndSettings();
                    const { drop } = createDragAndDrop(directory, format, [
                        new CollectionDirectory(join(directory, "users")),
                        new CollectionDirectory(join(directory, target)),
                    ]);

                    await drop("users", target);

                    expect(showInformationMessage).not.toHaveBeenCalled();
                    expect(await readdir(directory)).not.toContain("users");
                    expect(
                        await readdir(join(directory, target, "users")),
                    ).toContain(request);
                },
            );

            it.each(["users", join("users", "reports")])(
                "rejects moving users into %s",
                async (target) => {
                    const directory = await createTemporaryDirectory({
                        "users/reports/.keep": "",
                    });
                    const { applyEdit, showInformationMessage } =
                        mockDialogsAndSettings();
                    const { drop } = createDragAndDrop(directory, format, [
                        new CollectionDirectory(join(directory, "users")),
                        new CollectionDirectory(
                            join(directory, "users", "reports"),
                        ),
                    ]);

                    await drop("users", target);

                    expect(getShownMessages(showInformationMessage)).toEqual([
                        expect.stringContaining("Cannot use a descendant item"),
                    ]);
                    expect(applyEdit).not.toHaveBeenCalled();
                },
            );
        },
    );

    describe("handleDrop with names that are prefixed with sequences", () => {
        it("offers to overwrite a file with the same name", async () => {
            const directory = await createTemporaryDirectory({
                "a/00010_x.bru": requestContent(
                    CollectionFormat.Bru,
                    "x",
                    10,
                    runRequestBlock("moved"),
                ),
                "b/00010_x.bru": requestContent(CollectionFormat.Bru, "x", 10),
            });
            const { showInformationMessage, showErrorMessage } =
                mockDialogsAndSettings();
            const { drop } = createDragAndDrop(directory, bru, [
                new CollectionDirectory(join(directory, "a")),
                new CollectionDirectory(join(directory, "b")),
                new BrunoRequestFile(join(directory, "a", "00010_x.bru"), 10),
                new BrunoRequestFile(join(directory, "b", "00010_x.bru"), 10),
            ]);

            await drop(join("a", "00010_x.bru"), "b");

            expect(showErrorMessage).not.toHaveBeenCalled();
            expect(getShownMessages(showInformationMessage)).toContainEqual(
                expect.stringContaining("Do you want to overwrite it?"),
            );
            expect(await readdir(join(directory, "a"))).toEqual([]);
            expect(await readdir(join(directory, "b"))).toEqual([
                "00010_x.bru",
            ]);
            expect(
                await readFile(join(directory, "b", "00010_x.bru"), "utf-8"),
            ).toContain('runRequest("moved")');
        });

        it.each([
            { description: "without a sequence", targetSequence: undefined },
            { description: "with a sequence", targetSequence: 10 },
        ])(
            "offers to overwrite a folder with the same name in a target folder $description",
            async ({ targetSequence }) => {
                const directory = await createTemporaryDirectory({
                    "a/00010_users/moved.bru": requestContent(
                        CollectionFormat.Bru,
                        "moved",
                        10,
                    ),
                    "b/00010_users/replaced.bru": requestContent(
                        CollectionFormat.Bru,
                        "replaced",
                        10,
                    ),
                });
                const { showInformationMessage, showErrorMessage } =
                    mockDialogsAndSettings();
                const target = join(directory, "b");
                const { drop } = createDragAndDrop(directory, bru, [
                    new CollectionDirectory(join(directory, "a")),
                    targetSequence === undefined
                        ? new CollectionDirectory(target)
                        : createFolderItem(
                              target,
                              CollectionFormat.Bru,
                              targetSequence,
                          ),
                    new CollectionDirectory(
                        join(directory, "a", "00010_users"),
                    ),
                    new CollectionDirectory(
                        join(directory, "b", "00010_users"),
                    ),
                ]);

                await drop(join("a", "00010_users"), "b");

                expect(showErrorMessage).not.toHaveBeenCalled();
                expect(getShownMessages(showInformationMessage)).toContainEqual(
                    expect.stringContaining("Do you want to overwrite it?"),
                );
                expect(await readdir(join(directory, "a"))).toEqual([]);
                const [movedFolder, ...others] = await readdir(target);
                expect(others).toEqual([]);
                expect(await readdir(join(target, movedFolder))).toContain(
                    "moved.bru",
                );
                expect(await readdir(join(target, movedFolder))).not.toContain(
                    "replaced.bru",
                );
            },
        );

        it("rejects inserting a folder next to one with the same name", async () => {
            const directory = await createTemporaryDirectory({
                "a/00010_users/folder.bru": folderSettingsContent(
                    CollectionFormat.Bru,
                    "users",
                    10,
                ),
                "b/00010_users/folder.bru": folderSettingsContent(
                    CollectionFormat.Bru,
                    "users",
                    10,
                ),
                "b/00020_other/folder.bru": folderSettingsContent(
                    CollectionFormat.Bru,
                    "other",
                    20,
                ),
            });
            const { applyEdit, showErrorMessage } = mockDialogsAndSettings(
                FolderDropInsertionOption.InsertBeforeTarget,
            );
            const { drop } = createDragAndDrop(directory, bru, [
                new CollectionDirectory(join(directory, "a")),
                new CollectionDirectory(join(directory, "b")),
                ...[
                    { path: join("a", "00010_users"), sequence: 10 },
                    { path: join("b", "00010_users"), sequence: 10 },
                    { path: join("b", "00020_other"), sequence: 20 },
                ].map(({ path, sequence }) =>
                    createFolderItem(
                        join(directory, path),
                        CollectionFormat.Bru,
                        sequence,
                    ),
                ),
            ]);

            await drop(join("a", "00010_users"), join("b", "00020_other"));

            expect(getShownMessages(showErrorMessage)).toEqual([
                `${getMessageForNameUsedBySibling("users")} in 'b'.`,
            ]);
            expect(applyEdit).not.toHaveBeenCalled();
        });
    });

    describe("handleDrop with names without sequence prefixes", () => {
        it.each([
            FolderDropInsertionOption.InsertBeforeTarget,
            FolderDropInsertionOption.InsertAfterTarget,
        ])(
            "rejects moving a folder next to one with the same name for option '%s'",
            async (insertionOption) => {
                const directory = await createTemporaryDirectory({
                    "a/users/folder.bru": folderSettingsContent(
                        CollectionFormat.Bru,
                        "users",
                        2,
                    ),
                    "b/orders/folder.bru": folderSettingsContent(
                        CollectionFormat.Bru,
                        "orders",
                        1,
                    ),
                    "b/users/folder.bru": folderSettingsContent(
                        CollectionFormat.Bru,
                        "users",
                        2,
                    ),
                });
                const { applyEdit, showErrorMessage } = mockDialogsAndSettings(
                    insertionOption,
                    { prefixNamesWithSequence: false },
                );
                const { drop } = createDragAndDrop(directory, bru, [
                    new CollectionDirectory(join(directory, "a")),
                    new CollectionDirectory(join(directory, "b")),
                    createFolderItem(
                        join(directory, "a", "users"),
                        CollectionFormat.Bru,
                        2,
                    ),
                    createFolderItem(
                        join(directory, "b", "orders"),
                        CollectionFormat.Bru,
                        1,
                    ),
                    createFolderItem(
                        join(directory, "b", "users"),
                        CollectionFormat.Bru,
                        2,
                    ),
                ]);

                await drop(join("a", "users"), join("b", "orders"));

                expect(getShownMessages(showErrorMessage)).toEqual([
                    "Folder with name 'users' already exists in 'b'.",
                ]);
                expect(applyEdit).not.toHaveBeenCalled();
                expect(await readdir(join(directory, "a"))).toEqual(["users"]);
                expect((await readdir(join(directory, "b"))).sort()).toEqual([
                    "orders",
                    "users",
                ]);
            },
        );

        it("offers to insert next to a target folder with the sequence 0", async () => {
            const directory = await createTemporaryDirectory({
                "orders/folder.bru": folderSettingsContent(
                    CollectionFormat.Bru,
                    "orders",
                    0,
                ),
                "users/folder.bru": folderSettingsContent(
                    CollectionFormat.Bru,
                    "users",
                    2,
                ),
            });
            const { showInformationMessage } = mockDialogsAndSettings(
                FolderDropInsertionOption.InsertBeforeTarget,
                { prefixNamesWithSequence: false },
            );
            const { drop } = createDragAndDrop(directory, bru, [
                createFolderItem(
                    join(directory, "orders"),
                    CollectionFormat.Bru,
                    0,
                ),
                createFolderItem(
                    join(directory, "users"),
                    CollectionFormat.Bru,
                    2,
                ),
            ]);

            await drop("users", "orders");

            expect(showInformationMessage.mock.calls[0]).toContain(
                FolderDropInsertionOption.InsertBeforeTarget,
            );
        });
    });
});

/**
 * Confirms overwriting items and picks the given option when asked where to insert a folder.
 * Prefixing names with sequences is enabled unless `prefixNamesWithSequence` is set to `false`.
 */
function mockDialogsAndSettings(
    insertionOption = FolderDropInsertionOption.MoveIntoTargetAsSubfolder,
    { prefixNamesWithSequence = true } = {},
) {
    mockVsCodeSettings({
        "bru-as-code.prefixNamesWithSequence": prefixNamesWithSequence,
        "bru-as-code.sequenceStep": 10,
    });
    return {
        applyEdit: jest
            .spyOn(workspace, "applyEdit")
            .mockImplementation(applyWorkspaceEdit),
        showInformationMessage: jest
            .spyOn(window, "showInformationMessage")
            .mockImplementation((async (message: string) =>
                message.includes("overwrite")
                    ? DialogOptionLabelEnum.Confirm
                    : insertionOption) as never),
        showErrorMessage: jest.spyOn(window, "showErrorMessage"),
    };
}

function getShownMessages(dialogSpy: { mock: { calls: unknown[][] } }) {
    return dialogSpy.mock.calls.map(([message]) => message);
}

/**
 * Creates a drag and drop controller for a collection with the given items.
 * Returns a function for dragging and dropping one item onto another (all paths are relative to the directory).
 */
function createDragAndDrop(
    directory: string,
    format: CollectionFormat,
    items: CollectionItem[],
) {
    const { context, getTreeItem } = createExplorerCommandContext(
        directory,
        format,
        items,
    );
    const controller = new CollectionDragAndDropController(context);

    const drop = async (sourcePath: string, targetPath: string) => {
        // The transfer items are passed on as they are set when dragging.
        const dataTransfer = new Map() as unknown as DataTransfer;
        const token = {} as CancellationToken;

        controller.handleDrag([getTreeItem(sourcePath)], dataTransfer, token);
        await controller.handleDrop(
            getTreeItem(targetPath),
            dataTransfer,
            token,
        );
    };

    return { drop };
}
