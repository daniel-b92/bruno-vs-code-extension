import { describe, it, expect, jest, afterEach } from "@jest/globals";
import { join } from "path";
import {
    BrunoRequestFile,
    CollectionDirectory,
    CollectionFormat,
    CollectionItem,
    getFileExtensionForFormat,
} from "@global_shared";
import {
    createCollectionWithItems,
    folderSettingsContent,
    requestContent,
    useTemporaryDirectories,
} from "@global_shared/_testingUtils";
import { TypedCollectionItemProvider } from "@shared";
import { mockVsCodeSettings } from "../../../_testingUtils";
import { getPathForDuplicatedItem } from "./getPathForDuplicatedItem";
import { getCheckForNamesOfDuplicatedItem } from "./sequencePrefixUtils/getCheckForNamesOfDuplicatedItem";

describe("getPathForDuplicatedItem", () => {
    const createTemporaryDirectory = useTemporaryDirectories();

    afterEach(() => {
        jest.restoreAllMocks();
    });

    it.each([CollectionFormat.Bru, CollectionFormat.Yaml])(
        "does not use names of files that only differ in the prefix (%s)",
        async (format) => {
            mockPrefixSetting(true);
            const extension = getFileExtensionForFormat(format);

            expect(await duplicateFile(format, ["0010_a"])).toBe(
                `0010_a_Copy${extension}`,
            );
            expect(await duplicateFile(format, ["0010_a", "0015_a_Copy"])).toBe(
                `0010_a_Copy1${extension}`,
            );
            expect(
                await duplicateFile(format, [
                    "0010_a",
                    "0015_a_Copy",
                    "0020_a_Copy1",
                ]),
            ).toBe(`0010_a_Copy2${extension}`);
        },
    );

    it.each([CollectionFormat.Bru, CollectionFormat.Yaml])(
        "does not use names of folders that only differ in the prefix (%s)",
        async (format) => {
            mockPrefixSetting(true);

            expect(await duplicateFolder(format, ["0010_a"])).toBe(
                "0010_a_Copy",
            );
            expect(
                await duplicateFolder(format, ["0010_a", "0020_a_Copy"]),
            ).toBe("0010_a_Copy1");
        },
    );

    it.each([CollectionFormat.Bru, CollectionFormat.Yaml])(
        "does not use names of files that only differ in the prefix and the case (%s)",
        async (format) => {
            mockPrefixSetting(true);

            expect(await duplicateFile(format, ["0010_a", "0015_A_copy"])).toBe(
                `0010_a_Copy1${getFileExtensionForFormat(format)}`,
            );
        },
    );

    it("ignores prefixes if the setting is disabled", async () => {
        mockPrefixSetting(false);

        expect(
            await duplicateFile(CollectionFormat.Bru, [
                "0010_a",
                "0015_a_Copy",
            ]),
        ).toBe("0010_a_Copy.bru");
    });

    it("does not use existing paths", async () => {
        mockPrefixSetting(false);

        expect(await duplicateFile(CollectionFormat.Bru, ["a", "a_Copy"])).toBe(
            "a_Copy1.bru",
        );
    });

    it.each([
        [CollectionFormat.Bru, "v1.brunch"],
        [CollectionFormat.Yaml, "v1.yml-backup"],
    ])(
        "adds the copy suffix before the final extension even if it also occurs in the name (%s)",
        async (format, name) => {
            mockPrefixSetting(false);
            const extension = getFileExtensionForFormat(format);

            expect(await duplicateFile(format, [name])).toBe(
                `${name}_Copy${extension}`,
            );
            expect(await duplicateFile(format, [name, `${name}_Copy`])).toBe(
                `${name}_Copy1${extension}`,
            );
        },
    );

    it("keeps the parent folder when its name contains the file name", async () => {
        const directory = await createTemporaryDirectory({
            "request.bru-old/request.bru": "",
        });
        const folder = join(directory, "request.bru-old");

        expect(
            await getPathForDuplicatedItem(join(folder, "request.bru")),
        ).toBe(join(folder, "request_Copy.bru"));
    });

    it("returns undefined if the original item does not exist", async () => {
        const directory = await createTemporaryDirectory();

        expect(
            await getPathForDuplicatedItem(join(directory, "a.bru")),
        ).toBeUndefined();
    });

    /** Determines the name for a duplicate of the first file. */
    async function duplicateFile(format: CollectionFormat, names: string[]) {
        const extension = getFileExtensionForFormat(format);

        return await getNameForDuplicate(
            format,
            names.map((name) => ({
                contentPath: `${name}${extension}`,
                content: requestContent(
                    format,
                    getStoredName(name),
                    getSequence(name),
                ),
                createItem: (directory) =>
                    new BrunoRequestFile(
                        join(directory, `${name}${extension}`),
                        getSequence(name),
                    ),
            })),
        );
    }

    /** Determines the name for a duplicate of the first folder. */
    async function duplicateFolder(format: CollectionFormat, names: string[]) {
        const extension = getFileExtensionForFormat(format);

        return await getNameForDuplicate(
            format,
            names.map((name) => {
                const sequence = getSequenceOfFolder(name);

                return {
                    contentPath: `${name}/folder${extension}`,
                    content: folderSettingsContent(
                        format,
                        getStoredName(name),
                        sequence,
                    ),
                    createItem: (directory) =>
                        new CollectionDirectory(
                            join(directory, name),
                            join(directory, name, `folder${extension}`),
                            sequence,
                        ),
                };
            }),
        );
    }

    async function getNameForDuplicate(
        format: CollectionFormat,
        data: {
            contentPath: string;
            content: string;
            createItem: (directory: string) => CollectionItem;
        }[],
    ) {
        const directory = await createTemporaryDirectory(
            Object.fromEntries(
                data.map(({ contentPath, content }) => [contentPath, content]),
            ),
        );
        const items = data.map(({ createItem }) => createItem(directory));
        const { collection } =
            createCollectionWithItems<TypedCollectionItemProvider>(
                items,
                format,
                [],
                directory,
            );
        const path = await getPathForDuplicatedItem(
            items[0].getPath(),
            await getCheckForNamesOfDuplicatedItem(collection, items[0]),
        );

        return path?.substring(directory.length + 1);
    }
});

function mockPrefixSetting(isEnabled: boolean) {
    mockVsCodeSettings({
        "bru-as-code.prefixNamesWithSequence": isEnabled,
        "bru-as-code.sequenceStep": 10,
    });
}

function getSequence(name: string) {
    const match = /^(\d+)_/.exec(name);
    return match ? Number.parseInt(match[1], 10) : undefined;
}

function getStoredName(name: string) {
    return name.replace(/^\d+_/, "");
}

/** The folders in these tests always have a sequence, since their settings files are created with one. */
function getSequenceOfFolder(name: string) {
    const sequence = getSequence(name);

    if (sequence === undefined) {
        throw new Error(`Folder name '${name}' has no sequence prefix.`);
    }

    return sequence;
}
