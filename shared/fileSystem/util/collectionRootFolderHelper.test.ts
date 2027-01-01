import { describe, it, expect } from "@jest/globals";
import { basename, join } from "path";
import {
    absolutePath,
    minimalBrunoJson,
    useTemporaryDirectories,
} from "../../_testingUtils";
import { CollectionFormat } from "../../baseModel/interfaces";
import { CollectionDirectory } from "../../baseModel/collectionDirectory";
import { NonBrunoFile } from "../../baseModel/files/nonBrunoFile";
import {
    getAllCollectionRootDirectories,
    isCollectionRootFile,
} from "./collectionRootFolderHelper";

describe("getAllCollectionRootDirectories", () => {
    const createTemporaryDirectory = useTemporaryDirectories();

    it("finds bru and yaml collections", async () => {
        const workspace = await createWorkspace();

        const { roots, conflicts } = await getAllCollectionRootDirectories([
            workspace,
        ]);

        expect(getRootNamesWithFormat(roots)).toEqual([
            "bruCollection (Bru)",
            "yamlCollection (Yaml)",
        ]);
        expect(
            conflicts.map(({ rootFilePath }) => rootFilePath).sort(),
        ).toEqual([
            join(workspace, "bothFormats", "bruno.json"),
            join(workspace, "bothFormats", "opencollection.yml"),
        ]);
    });

    it("ignores a root that contains another root in a subdirectory", async () => {
        const workspace = await createTemporaryDirectory({
            "outer/bruno.json": minimalBrunoJson,
            "outer/req.bru": bruRequest,
            "outer/inner/opencollection.yml":
                "opencollection: 1.0.0\ninfo:\n  name: yaml\n",
        });

        const { roots, conflicts } = await getAllCollectionRootDirectories([
            workspace,
        ]);

        expect(getRootNamesWithFormat(roots)).toEqual(["inner (Yaml)"]);
        expect(conflicts).toEqual([
            {
                rootFilePath: join(workspace, "outer", "bruno.json"),
                conflictingFilePaths: [
                    join(workspace, "outer", "inner", "opencollection.yml"),
                ],
            },
        ]);
    });

    it("does not treat an environment named 'opencollection' as a conflicting root file", async () => {
        const workspace = await createTemporaryDirectory({
            "yamlCollection/opencollection.yml":
                "opencollection: 1.0.0\ninfo:\n  name: yaml\n",
            "yamlCollection/environments/opencollection.yml": "name: env\n",
        });

        const { roots, conflicts } = await getAllCollectionRootDirectories([
            workspace,
        ]);

        expect(getRootNamesWithFormat(roots)).toEqual([
            "yamlCollection (Yaml)",
        ]);
        expect(conflicts).toEqual([]);
    });

    it.each([
        ["a 'bruno.json' without the type 'collection'", "{}"],
        ["a 'bruno.json' with another type", `{"type": "workspace"}`],
        ["a 'bruno.json' with invalid JSON", `{"type": "collection"`],
    ])("does not find a bru collection with %s", async (_, content) => {
        const workspace = await createTemporaryDirectory({
            "col/bruno.json": content,
            "col/req.bru": bruRequest,
        });

        const { roots, conflicts } = await getAllCollectionRootDirectories([
            workspace,
        ]);

        expect(roots).toEqual([]);
        expect(conflicts).toEqual([]);
    });

    it("does not find a yaml collection if 'opencollection.yml' does not define the key 'opencollection'", async () => {
        const workspace = await createTemporaryDirectory({
            "col/opencollection.yml": "info:\n  name: yaml\n",
        });

        const { roots, conflicts } = await getAllCollectionRootDirectories([
            workspace,
        ]);

        expect(roots).toEqual([]);
        expect(conflicts).toEqual([]);
    });

    it("does not let a stray 'bruno.json' hide a yaml collection", async () => {
        const workspace = await createTemporaryDirectory({
            "col/bruno.json": minimalBrunoJson,
            "col/opencollection.yml":
                "opencollection: 1.0.0\ninfo:\n  name: yaml\n",
        });

        const { roots, conflicts } = await getAllCollectionRootDirectories([
            workspace,
        ]);

        expect(getRootNamesWithFormat(roots)).toEqual(["col (Yaml)"]);
        expect(conflicts).toEqual([]);
    });

    it("finds a yaml collection located in a folder named 'environments'", async () => {
        const workspace = await createTemporaryDirectory({
            "environments/opencollection.yml":
                "opencollection: 1.0.0\ninfo:\n  name: yaml\n",
        });

        const { roots } = await getAllCollectionRootDirectories([workspace]);

        expect(getRootNamesWithFormat(roots)).toEqual(["environments (Yaml)"]);
    });

    it("detects nested bru collections", async () => {
        const workspace = await createTemporaryDirectory({
            "outer/bruno.json": minimalBrunoJson,
            "outer/req.bru": bruRequest,
            "outer/inner/bruno.json": minimalBrunoJson,
            "outer/inner/req.bru": bruRequest,
        });

        const { roots, conflicts } = await getAllCollectionRootDirectories([
            workspace,
        ]);

        expect(getRootNamesWithFormat(roots)).toEqual(["inner (Bru)"]);
        expect(conflicts.map(({ rootFilePath }) => rootFilePath)).toEqual([
            join(workspace, "outer", "bruno.json"),
        ]);
    });

    it("does not treat a request named 'opencollection' as a nested collection root", async () => {
        const workspace = await createTemporaryDirectory({
            "api/opencollection.yml":
                "opencollection: 1.0.0\ninfo:\n  name: api\n",
            "api/users/opencollection.yml":
                "info:\n  name: users\n  type: http\n  seq: 1\n",
        });

        const { roots, conflicts } = await getAllCollectionRootDirectories([
            workspace,
        ]);

        expect(getRootNamesWithFormat(roots)).toEqual(["api (Yaml)"]);
        expect(conflicts).toEqual([]);
    });

    it("does not treat a folder as a yaml collection when 'opencollection.yml' is a directory", async () => {
        const workspace = await createTemporaryDirectory({
            "notACollection/opencollection.yml/child.txt": "",
        });

        const { roots } = await getAllCollectionRootDirectories([workspace]);

        expect(roots).toEqual([]);
    });

    it("finds bru and yaml collections if the workspace path contains glob characters", async () => {
        const parent = await createTemporaryDirectory({
            "[draft]/bruCollection/bruno.json": minimalBrunoJson,
            "[draft]/bruCollection/req.bru": bruRequest,
            "[draft]/yamlCollection/opencollection.yml":
                "opencollection: 1.0.0\ninfo:\n  name: yaml\n",
        });

        const { roots, conflicts } = await getAllCollectionRootDirectories([
            join(parent, "[draft]"),
        ]);

        expect(getRootNamesWithFormat(roots)).toEqual([
            "bruCollection (Bru)",
            "yamlCollection (Yaml)",
        ]);
        expect(conflicts).toEqual([]);
    });

    it("finds bru and yaml collections in folders whose names contain glob characters", async () => {
        const workspace = await createTemporaryDirectory({
            "[draft]/bruno.json": minimalBrunoJson,
            "[draft]/req.bru": bruRequest,
            "{a,b}/opencollection.yml":
                "opencollection: 1.0.0\ninfo:\n  name: yaml\n",
        });

        const { roots, conflicts } = await getAllCollectionRootDirectories([
            workspace,
        ]);

        expect(getRootNamesWithFormat(roots)).toEqual([
            "[draft] (Bru)",
            "{a,b} (Yaml)",
        ]);
        expect(conflicts).toEqual([]);
    });

    async function createWorkspace() {
        return await createTemporaryDirectory({
            "bruCollection/bruno.json": minimalBrunoJson,
            "bruCollection/req.bru": bruRequest,
            "yamlCollection/opencollection.yml":
                "opencollection: 1.0.0\ninfo:\n  name: yaml\n",
            // When both root files exist in one directory, they conflict with each other.
            "bothFormats/bruno.json": minimalBrunoJson,
            "bothFormats/req.bru": bruRequest,
            "bothFormats/opencollection.yml":
                "opencollection: 1.0.0\ninfo:\n  name: both\n",
        });
    }

    const bruRequest = "meta {\n  name: req\n  type: http\n  seq: 1\n}\n";

    function getRootNamesWithFormat(
        roots: { rootFolder: string; format: CollectionFormat }[],
    ) {
        return roots
            .map(({ rootFolder, format }) => ({
                name: basename(rootFolder),
                format,
            }))
            .sort((a, b) => a.name.localeCompare(b.name))
            .map(({ name, format }) => `${name} (${format})`);
    }
});

describe("isCollectionRootFile", () => {
    const root = absolutePath("workspace", "collection");

    it.each([
        [CollectionFormat.Bru, "bruno.json"],
        [CollectionFormat.Yaml, "opencollection.yml"],
    ])("detects the root file for the %s format", (format, rootFileName) => {
        expect(
            isCollectionRootFile(
                new NonBrunoFile(join(root, rootFileName)),
                root,
                format,
            ),
        ).toBe(true);
    });

    it.each([
        [CollectionFormat.Bru, "opencollection.yml"],
        [CollectionFormat.Yaml, "bruno.json"],
    ])(
        "does not treat the root file of the other format as root file for the %s format",
        (format, fileName) => {
            expect(
                isCollectionRootFile(
                    new NonBrunoFile(join(root, fileName)),
                    root,
                    format,
                ),
            ).toBe(false);
        },
    );

    it("does not treat a file with the same name in a subfolder as root file", () => {
        expect(
            isCollectionRootFile(
                new NonBrunoFile(join(root, "subfolder", "bruno.json")),
                root,
                CollectionFormat.Bru,
            ),
        ).toBe(false);
    });

    it("does not treat a directory named like the root file as root file", () => {
        expect(
            isCollectionRootFile(
                new CollectionDirectory(join(root, "bruno.json")),
                root,
                CollectionFormat.Bru,
            ),
        ).toBe(false);
    });
});
