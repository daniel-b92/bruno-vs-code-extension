import { describe, it, expect } from "@jest/globals";
import {
    AdditionalCollectionDataProviderType,
    CollectionData,
    CollectionDirectory,
} from "../..";
import { isModifiedItemOutdated } from "./isModifiedItemOutdated";

describe("isModifiedItemOutdated", () => {
    it("reports changed tags of directories", () => {
        const { isOutdated, details } = isModifiedItemOutdated(
            createData(["a"]),
            createData(["a", "b"]),
            additionalDataProvider,
        );

        expect(isOutdated).toBe(true);
        expect(details.tagsOutdated).toBe(true);
        expect(details.sequenceOutdated).toBe(false);
    });

    it("reports added tags of directories", () => {
        expect(
            isModifiedItemOutdated(
                createData(undefined),
                createData(["a"]),
                additionalDataProvider,
            ).details.tagsOutdated,
        ).toBe(true);
    });

    it.each([
        ["removed", ["a", "b"], ["a"]],
        ["replaced", ["a", "b"], ["a", "c"]],
        ["completely removed", ["a"], undefined],
    ])("reports %s tags of directories", (_, oldTags, newTags) => {
        expect(
            isModifiedItemOutdated(
                createData(oldTags),
                createData(newTags),
                additionalDataProvider,
            ),
        ).toEqual({
            isOutdated: true,
            details: {
                sequenceOutdated: false,
                tagsOutdated: true,
                additionalDataOutdated: false,
            },
        });
    });

    it.each([
        ["changed", 1, 2],
        ["added", undefined, 1],
        ["removed", 1, undefined],
    ])(
        "reports a %s sequence of directories",
        (_, oldSequence, newSequence) => {
            expect(
                isModifiedItemOutdated(
                    createDataWithSequence(oldSequence),
                    createDataWithSequence(newSequence),
                    additionalDataProvider,
                ),
            ).toEqual({
                isOutdated: true,
                details: {
                    sequenceOutdated: true,
                    tagsOutdated: false,
                    additionalDataOutdated: false,
                },
            });
        },
    );

    it("reports outdated additional data according to the data provider", () => {
        expect(
            isModifiedItemOutdated<string>(
                { ...createData(["a"]), additionalData: "old" },
                { ...createData(["a"]), additionalData: "new" },
                {
                    ...additionalDataProvider,
                    callback: () => "new",
                    isAdditionalDataOutdated: (oldData, newData) =>
                        oldData == "old" && newData == "new",
                },
            ),
        ).toEqual({
            isOutdated: true,
            details: {
                sequenceOutdated: false,
                tagsOutdated: false,
                additionalDataOutdated: true,
            },
        });
    });

    it("reports reordered tags of directories", () => {
        expect(
            isModifiedItemOutdated(
                createData(["a", "b"]),
                createData(["b", "a"]),
                additionalDataProvider,
            ).details.tagsOutdated,
        ).toBe(true);
    });

    it("does not report unchanged tags of directories", () => {
        expect(
            isModifiedItemOutdated(
                createData(["a", "b"]),
                createData(["a", "b"]),
                additionalDataProvider,
            ).isOutdated,
        ).toBe(false);
    });

    it.each([
        ["a removed tag replaced with a duplicate", ["a", "b"], ["a", "a"]],
        ["a duplicate replaced with a different tag", ["a", "a"], ["a", "b"]],
        ["different duplicate counts", ["a", "a", "b"], ["a", "b", "b"]],
    ])("reports outdated tags for %s", (_, oldTags, newTags) => {
        const { isOutdated, details } = isModifiedItemOutdated(
            createData(oldTags),
            createData(newTags),
            additionalDataProvider,
        );

        expect(isOutdated).toBe(true);
        expect(details.tagsOutdated).toBe(true);
        expect(details.sequenceOutdated).toBe(false);
        expect(details.additionalDataOutdated).toBe(false);
    });

    it("does not report unchanged tags if they contain duplicates", () => {
        expect(
            isModifiedItemOutdated(
                createData(["a", "a", "b"]),
                createData(["a", "a", "b"]),
                additionalDataProvider,
            ).isOutdated,
        ).toBe(false);
    });

    it.each([
        [undefined, undefined],
        ["/collection/folder/folder.bru", "/collection/folder/folder.bru"],
        ["c:\\work\\col\\collection.bru", "C:\\work\\col\\collection.bru"],
        ["D:\\work\\col\\folder.yml", "d:\\work\\col\\folder.yml"],
        ["c:/work/col/collection.bru", "C:/work/col/collection.bru"],
    ])(
        "does not report outdated additional data for equivalent settings file paths %s and %s",
        (oldSettingsFilePath, newSettingsFilePath) => {
            expect(
                isModifiedItemOutdated(
                    createDataWithSettingsFile(undefined, oldSettingsFilePath),
                    createDataWithSettingsFile(undefined, newSettingsFilePath),
                    additionalDataProvider,
                ),
            ).toEqual({
                isOutdated: false,
                details: {
                    sequenceOutdated: false,
                    tagsOutdated: false,
                    additionalDataOutdated: false,
                },
            });
        },
    );

    it.each([
        ["added", undefined, "/collection/folder/folder.bru"],
        ["deleted", "/collection/folder/folder.bru", undefined],
        [
            "changed",
            "/collection/folder/folder.bru",
            "/collection/folder/folder.yml",
        ],
        ["added on Windows", undefined, "c:\\work\\col\\collection.bru"],
        ["deleted on Windows", "C:\\work\\col\\collection.bru", undefined],
        [
            "replaced on Windows",
            "c:\\work\\col\\collection.bru",
            "C:\\work\\col\\opencollection.yml",
        ],
        [
            "moved to a different drive",
            "c:\\work\\col\\collection.bru",
            "D:\\work\\col\\collection.bru",
        ],
        [
            "changed in a directory name",
            "c:\\work\\col\\collection.bru",
            "C:\\work\\Col\\collection.bru",
        ],
        [
            "changed in a file name",
            "c:\\work\\col\\collection.bru",
            "C:\\work\\col\\Collection.bru",
        ],
        [
            "changed in separators",
            "c:\\work\\col\\collection.bru",
            "C:/work/col/collection.bru",
        ],
        [
            "changed in a POSIX path",
            "/collection/folder.bru",
            "/Collection/folder.bru",
        ],
    ])(
        "reports outdated additional data of directories if the settings file was %s",
        (_, oldSettingsFilePath, newSettingsFilePath) => {
            const { isOutdated, details } = isModifiedItemOutdated(
                createDataWithSettingsFile(undefined, oldSettingsFilePath),
                createDataWithSettingsFile(undefined, newSettingsFilePath),
                additionalDataProvider,
            );

            expect(isOutdated).toBe(true);
            expect(details.additionalDataOutdated).toBe(true);
            expect(details.sequenceOutdated).toBe(false);
            expect(details.tagsOutdated).toBe(false);
        },
    );
});

function createData(tags: string[] | undefined) {
    return createDataWithSettingsFile(tags, "/collection/folder/folder.bru");
}

function createDataWithSequence(
    sequence: number | undefined,
): CollectionData<undefined> {
    return {
        item: new CollectionDirectory(
            "/collection/folder",
            "/collection/folder/folder.bru",
            sequence,
        ),
        additionalData: undefined,
    };
}

function createDataWithSettingsFile(
    tags: string[] | undefined,
    settingsFilePath: string | undefined,
): CollectionData<undefined> {
    return {
        item: new CollectionDirectory(
            "/collection/folder",
            settingsFilePath,
            1,
            tags,
        ),
        additionalData: undefined,
    };
}

const additionalDataProvider = {
    paramType: AdditionalCollectionDataProviderType.SimpleCollectionItem,
    callback: () => undefined,
    isAdditionalDataOutdated: () => false,
} as const;
