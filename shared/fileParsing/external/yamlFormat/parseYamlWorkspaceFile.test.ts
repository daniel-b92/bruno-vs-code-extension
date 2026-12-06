import { describe, it, expect } from "@jest/globals";
import { parseYamlWorkspaceFile } from "./parseYamlWorkspaceFile";

describe("parseYamlWorkspaceFile", () => {
    it("should parse the name and the collection paths of a workspace file", () => {
        const result = parseYamlWorkspaceFile(`opencollection: 1.0.0
info:
  name: My workspace
  type: workspace
collections:
  - name: users-api
    path: collections/users-api
  - name: legacy
    path: ../../other-projects/legacy-proxy
  - name: absolute
    path: /some/absolute/path
`);

        expect(result).toEqual({
            name: "My workspace",
            collectionPaths: [
                "collections/users-api",
                "../../other-projects/legacy-proxy",
                "/some/absolute/path",
            ],
        });
    });

    it.each([
        ["a different type", "info:\n  name: x\n  type: collection\n"],
        ["no type", "info:\n  name: x\n"],
        ["no info", "collections:\n  - path: a\n"],
        ["an empty file", ""],
        ["invalid yaml", "info: [\n  type: workspace"],
    ])("should return undefined for %s", (_, content) => {
        expect(parseYamlWorkspaceFile(content)).toBeUndefined();
    });

    it("should return no collection paths if the collections are missing", () => {
        expect(
            parseYamlWorkspaceFile("info:\n  name: x\n  type: workspace\n"),
        ).toEqual({ name: "x", collectionPaths: [] });
    });

    it("should skip collections without a string path", () => {
        const result = parseYamlWorkspaceFile(`info:
  type: workspace
collections:
  - name: no-path
  - path: 12
  - path: ""
  - just a string
  - path: valid
`);

        expect(result?.collectionPaths).toEqual(["valid"]);
        expect(result?.name).toBeUndefined();
    });

    it("should ignore collections that are not a list", () => {
        expect(
            parseYamlWorkspaceFile(
                "info:\n  type: workspace\ncollections: nope\n",
            )?.collectionPaths,
        ).toEqual([]);
    });
});
