import { describe, it, expect } from "@jest/globals";
import { resolve } from "path";
import { resolveBrunoWorkspaceCollectionPaths } from "./resolveBrunoWorkspaceCollectionPaths";

describe("resolveBrunoWorkspaceCollectionPaths", () => {
    const root = resolve("/projects/workspace");

    it("should resolve relative, parent-relative and absolute paths", () => {
        const absolute = resolve("/somewhere/else/col");

        expect(
            resolveBrunoWorkspaceCollectionPaths(root, [
                "collections/a",
                "./collections/b/",
                "../../other/legacy",
                absolute,
            ]),
        ).toEqual([
            resolve(root, "collections/a"),
            resolve(root, "collections/b"),
            resolve("/other/legacy"),
            absolute,
        ]);
    });

    it("should trim the paths and accept backslashes as separators", () => {
        expect(
            resolveBrunoWorkspaceCollectionPaths(root, [
                " collections\\a ",
                "..\\other\\b",
            ]),
        ).toEqual([
            resolve(root, "collections/a"),
            resolve(root, "../other/b"),
        ]);
    });
});
