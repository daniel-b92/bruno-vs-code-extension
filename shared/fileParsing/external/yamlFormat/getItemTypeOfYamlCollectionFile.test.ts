import { describe, it, expect } from "@jest/globals";
import { parseDocument } from "yaml";
import { BrunoFileType } from "../../..";
import { getItemTypeOfYamlCollectionFile } from "./getItemTypeOfYamlCollectionFile";

describe("getItemTypeOfYamlCollectionFile", () => {
    it("returns the folder settings file type for files named 'folder.yml'", () => {
        expect(
            getItemTypeOfYamlCollectionFile(
                "/collection/sub/folder.yml",
                "info:\n  type: folder\n",
            ),
        ).toBe(BrunoFileType.FolderSettingsFile);
    });

    it("returns the collection settings file type for files with the top-level key 'opencollection'", () => {
        expect(
            getItemTypeOfYamlCollectionFile(
                "/collection/opencollection.yml",
                "opencollection: 1.0.0\n",
            ),
        ).toBe(BrunoFileType.CollectionSettingsFile);
    });

    it("returns the request file type for all other files", () => {
        expect(
            getItemTypeOfYamlCollectionFile(
                "/collection/request.yml",
                "info:\n  type: http\n",
            ),
        ).toBe(BrunoFileType.RequestFile);
        expect(
            getItemTypeOfYamlCollectionFile(
                "/collection/environments/opencollection.yml",
                "variables: []\n",
            ),
        ).toBe(BrunoFileType.RequestFile);
        expect(
            getItemTypeOfYamlCollectionFile("/collection/request.yml", ""),
        ).toBe(BrunoFileType.RequestFile);
    });

    it("does not treat a nested key 'opencollection' as the collection settings file", () => {
        expect(
            getItemTypeOfYamlCollectionFile(
                "/collection/request.yml",
                "info:\n  opencollection: 1.0.0\n",
            ),
        ).toBe(BrunoFileType.RequestFile);
    });

    it("uses the given parsed document", () => {
        const text = "opencollection: 1.0.0\n";

        expect(
            getItemTypeOfYamlCollectionFile(
                "/collection/opencollection.yml",
                "ignored: true\n",
                parseDocument(text),
            ),
        ).toBe(BrunoFileType.CollectionSettingsFile);
    });
});
