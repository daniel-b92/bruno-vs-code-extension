import { describe, it, expect } from "@jest/globals";
import { resolve } from "path";
import { normalizePath } from "../../..";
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
            normalizePath(resolve(root, "collections/a")),
            normalizePath(resolve(root, "collections/b")),
            normalizePath(resolve("/other/legacy")),
            normalizePath(absolute),
        ]);
    });
});
