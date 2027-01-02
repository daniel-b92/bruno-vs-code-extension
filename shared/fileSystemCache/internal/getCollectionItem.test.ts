import { describe, it, expect } from "@jest/globals";
import { join } from "path";
import {
    BrunoAppFile,
    BrunoEnvironmentFile,
    BrunoFileType,
    BrunoRequestFile,
    CollectionDirectory,
    CollectionFormat,
    NonBrunoFile,
    NonBrunoSpecificItemType,
    Position,
    Range,
} from "../..";
import {
    createCollectionWithEnvironments,
    useTemporaryDirectories,
} from "../../_testingUtils";
import {
    getCollectionItem,
    getCollectionItemForFile,
} from "./getCollectionItem";

describe("getCollectionItemForFile", () => {
    const createTemporaryDirectory = useTemporaryDirectories();

    it("ignores a fractional sequence in a Bru request", async () => {
        const path = await createFileInTemporaryDirectory(
            "request.bru",
            "meta {\n  name: Req\n  type: http\n  seq: 1.5\n}\n",
        );
        const result = (await getCollectionItemForFile(
            path,
            BrunoFileType.RequestFile,
            CollectionFormat.Bru,
        )) as BrunoRequestFile;

        expect(result.getSequence()).toBeUndefined();
    });

    it("caches a valid top level 'extends' field", async () => {
        const filePath = await createFileInTemporaryDirectory(
            "Test.bru",
            `extends: Base\n\nvars {\n  first: 1\n}`,
        );

        const result = (await getCollectionItemForFile(
            filePath,
            BrunoFileType.EnvironmentFile,
            CollectionFormat.Bru,
        )) as BrunoEnvironmentFile;

        expect(result.getExtends()).toBe("Base");
        expect(result.getVariables()).toEqual([
            expect.objectContaining({ key: "first", value: "1" }),
        ]);
    });

    it("caches the enabled secret variables by name only", async () => {
        const filePath = await createFileInTemporaryDirectory(
            "Test.bru",
            `vars {\n  first: 1\n}\n\nvars:secret [\n  apiKey,\n  ~disabledKey\n]\n`,
        );

        const result = (await getCollectionItemForFile(
            filePath,
            BrunoFileType.EnvironmentFile,
            CollectionFormat.Bru,
        )) as BrunoEnvironmentFile;

        expect(
            result
                .getVariables()
                .map(({ key, value, secret }) => ({ key, value, secret })),
        ).toEqual([
            { key: "first", value: "1", secret: undefined },
            { key: "apiKey", value: "", secret: true },
        ]);
    });

    it.each([
        ["a trailing comma", "  apiKey,\n  ~disabledKey,\n  token,\n", 3],
        ["blank lines", "  apiKey,\n\n  ~disabledKey,\n  token\n\n", 4],
    ])(
        "caches all secret variables if the block contains %s",
        async (_, entries, lineOfLastEntry) => {
            const filePath = await createFileInTemporaryDirectory(
                "Test.bru",
                `vars:secret [\n${entries}]\n`,
            );

            const result = (await getCollectionItemForFile(
                filePath,
                BrunoFileType.EnvironmentFile,
                CollectionFormat.Bru,
            )) as BrunoEnvironmentFile;

            expect(
                result
                    .getVariables()
                    .map(({ key, keyRange }) => ({ key, keyRange })),
            ).toEqual([
                {
                    key: "apiKey",
                    keyRange: new Range(new Position(1, 2), new Position(1, 8)),
                },
                {
                    key: "token",
                    keyRange: new Range(
                        new Position(lineOfLastEntry, 2),
                        new Position(lineOfLastEntry, 7),
                    ),
                },
            ]);
        },
    );

    it("caches an environment file with an empty 'vars:secret' block", async () => {
        const filePath = await createFileInTemporaryDirectory(
            "Test.bru",
            `vars {\n  first: 1\n}\n\nvars:secret [\n]\n`,
        );

        const result = (await getCollectionItemForFile(
            filePath,
            BrunoFileType.EnvironmentFile,
            CollectionFormat.Bru,
        )) as BrunoEnvironmentFile;

        expect(result.getVariables()).toEqual([
            expect.objectContaining({ key: "first", value: "1" }),
        ]);
    });

    it("caches secret variables when there is no 'vars' block", async () => {
        const filePath = await createFileInTemporaryDirectory(
            "Test.bru",
            `vars:secret [\n  apiKey\n]\n`,
        );

        const result = (await getCollectionItemForFile(
            filePath,
            BrunoFileType.EnvironmentFile,
            CollectionFormat.Bru,
        )) as BrunoEnvironmentFile;

        expect(result.getVariables()).toEqual([
            expect.objectContaining({ key: "apiKey", secret: true }),
        ]);
    });

    it("does not cache an 'extends' field when it is defined multiple times", async () => {
        const filePath = await createFileInTemporaryDirectory(
            "Test.bru",
            `extends: Base\nextends: Other\n\nvars {\n  first: 1\n}`,
        );

        const result = (await getCollectionItemForFile(
            filePath,
            BrunoFileType.EnvironmentFile,
            CollectionFormat.Bru,
        )) as BrunoEnvironmentFile;

        expect(result.getExtends()).toBeUndefined();
    });

    it("caches no 'extends' field when none is present", async () => {
        const filePath = await createFileInTemporaryDirectory(
            "Test.bru",
            `vars {\n  first: 1\n}`,
        );

        const result = (await getCollectionItemForFile(
            filePath,
            BrunoFileType.EnvironmentFile,
            CollectionFormat.Bru,
        )) as BrunoEnvironmentFile;

        expect(result.getExtends()).toBeUndefined();
    });
    it("returns a NonBrunoFile for OtherFileType", async () => {
        const result = await getCollectionItemForFile(
            "/some/path/script.js",
            NonBrunoSpecificItemType.OtherFileType,
            CollectionFormat.Bru,
        );

        expect(result).toBeInstanceOf(NonBrunoFile);
        expect(result?.getPath()).toBe("/some/path/script.js");
        expect(result?.getItemType()).toBe(
            NonBrunoSpecificItemType.OtherFileType,
        );
    });

    it("returns undefined for an unknown item type", async () => {
        const result = await getCollectionItemForFile(
            "/some/path/unknown",
            "unknown" as BrunoFileType,
            CollectionFormat.Bru,
        );

        expect(result).toBeUndefined();
    });

    describe("for the yaml format", () => {
        it("caches sequence and tags of a request file", async () => {
            const path = await createFileInTemporaryDirectory(
                "request.yml",
                `info:\n  name: Req\n  type: http\n  seq: 3\n  tags:\n    - smoke\n    - other\nhttp:\n  method: GET\n  url: http://localhost\n`,
            );

            const result = (await getCollectionItemForFile(
                path,
                BrunoFileType.RequestFile,
                CollectionFormat.Yaml,
            )) as BrunoRequestFile;

            expect(result).toBeInstanceOf(BrunoRequestFile);
            expect(result.getSequence()).toBe(3);
            expect(result.getTags()).toEqual(["smoke", "other"]);
        });

        it("still returns a request file when the info section is invalid", async () => {
            const path = await createFileInTemporaryDirectory(
                "request.yml",
                "foo: bar\n",
            );

            const result = (await getCollectionItemForFile(
                path,
                BrunoFileType.RequestFile,
                CollectionFormat.Yaml,
            )) as BrunoRequestFile;

            expect(result).toBeInstanceOf(BrunoRequestFile);
            expect(result.getSequence()).toBeUndefined();
            expect(result.getTags()).toBeUndefined();
        });

        it("caches extends field and enabled variables of an environment file, with secret variables by name only", async () => {
            const path = await createFileInTemporaryDirectory(
                "Dev.yml",
                [
                    "name: Dev",
                    "extends: Base",
                    "variables:",
                    "  - name: first",
                    '    value: "1"',
                    "  - name: typed",
                    "    value:",
                    "      type: number",
                    '      data: "2"',
                    "  - name: disabledVar",
                    "    value: x",
                    "    disabled: true",
                    "  - secret: true",
                    "    name: secretVar",
                    "",
                ].join("\n"),
            );

            const result = (await getCollectionItemForFile(
                path,
                BrunoFileType.EnvironmentFile,
                CollectionFormat.Yaml,
            )) as BrunoEnvironmentFile;

            expect(result.getExtends()).toBe("Base");
            expect(
                result
                    .getVariables()
                    .map(({ key, value, secret }) => ({ key, value, secret })),
            ).toEqual([
                { key: "first", value: "1", secret: undefined },
                { key: "typed", value: "2", secret: undefined },
                { key: "secretVar", value: "", secret: true },
            ]);
        });

        it("returns an environment file without variables when the file is not valid yaml", async () => {
            const path = await createFileInTemporaryDirectory(
                "Dev.yml",
                "variables: [unclosed\n",
            );

            const result = (await getCollectionItemForFile(
                path,
                BrunoFileType.EnvironmentFile,
                CollectionFormat.Yaml,
            )) as BrunoEnvironmentFile;

            expect(result.getVariables()).toEqual([]);
            expect(result.getExtends()).toBeUndefined();
        });
    });

    describe("for directories in a yaml collection", () => {
        it("caches the sequence of the folder settings file", async () => {
            const root = await createTemporaryDirectory({
                "Folder1/folder.yml":
                    "info:\n  name: Folder1\n  type: folder\n  seq: 7\n",
            });
            const collection = createCollectionWithEnvironments(
                [],
                CollectionFormat.Yaml,
                root,
            );

            const result = (await getCollectionItem(collection, {
                path: join(root, "Folder1"),
                itemType: NonBrunoSpecificItemType.Directory,
            })) as CollectionDirectory;

            expect(result.getSequence()).toBe(7);
            expect(result.getSettingsFilePath()).toBe(
                join(root, "Folder1", "folder.yml"),
            );
        });

        it("caches the tags of the folder settings file", async () => {
            const root = await createTemporaryDirectory({
                "Folder1/folder.yml":
                    "info:\n  name: Folder1\n  type: folder\n  tags:\n    - a\n    - b\n",
            });
            const collection = createCollectionWithEnvironments(
                [],
                CollectionFormat.Yaml,
                root,
            );

            const result = (await getCollectionItem(collection, {
                path: join(root, "Folder1"),
                itemType: NonBrunoSpecificItemType.Directory,
            })) as CollectionDirectory;

            expect(result.getTags()).toEqual(["a", "b"]);
        });

        it("returns a directory without sequence when there is no folder settings file", async () => {
            const root = await createTemporaryDirectory({
                "Folder1/request.yml": "info:\n  name: r\n  type: http\n",
            });
            const collection = createCollectionWithEnvironments(
                [],
                CollectionFormat.Yaml,
                root,
            );

            const result = (await getCollectionItem(collection, {
                path: join(root, "Folder1"),
                itemType: NonBrunoSpecificItemType.Directory,
            })) as CollectionDirectory;

            expect(result.getSequence()).toBeUndefined();
            expect(result.getSettingsFilePath()).toBeUndefined();
        });
    });

    describe("for directories in a bru collection", () => {
        it("caches the sequence and tags of the folder settings file", async () => {
            const root = await createTemporaryDirectory({
                "Folder1/folder.bru":
                    "meta {\n  name: Folder1\n  seq: 4\n  tags: [\n    a\n    b\n  ]\n}\n",
            });
            const collection = createCollectionWithEnvironments(
                [],
                CollectionFormat.Bru,
                root,
            );

            const result = (await getCollectionItem(collection, {
                path: join(root, "Folder1"),
                itemType: NonBrunoSpecificItemType.Directory,
            })) as CollectionDirectory;

            expect(result.getSequence()).toBe(4);
            expect(result.getTags()).toEqual(["a", "b"]);
        });
    });

    it("caches the sequence of a bru app file", async () => {
        const filePath = await createFileInTemporaryDirectory(
            "app.bru",
            `meta {\n  name: app\n  type: app\n  seq: 4\n}\n`,
        );

        const result = (await getCollectionItemForFile(
            filePath,
            BrunoFileType.AppFile,
            CollectionFormat.Bru,
        )) as BrunoAppFile;

        expect(result.getSequence()).toBe(4);
    });

    it("caches the sequence of a yaml app file", async () => {
        const filePath = await createFileInTemporaryDirectory(
            "app.yml",
            `info:\n  name: app\n  type: app\n  seq: 4\ncode: foo\n`,
        );

        const result = (await getCollectionItemForFile(
            filePath,
            BrunoFileType.AppFile,
            CollectionFormat.Yaml,
        )) as BrunoAppFile;

        expect(result.getSequence()).toBe(4);
    });

    async function createFileInTemporaryDirectory(
        name: string,
        content: string,
    ) {
        return join(await createTemporaryDirectory({ [name]: content }), name);
    }
});
