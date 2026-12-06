import { describe, it, expect } from "@jest/globals";
import { join, resolve } from "path";
import {
    BrunoWorkspacePathKind,
    getBrunoWorkspacePathKind,
} from "./brunoWorkspacePaths";

describe("getBrunoWorkspacePathKind", () => {
    const root = resolve("/projects/workspace");

    it.each([
        ["workspace.yml", BrunoWorkspacePathKind.WorkspaceFile],
        [".env", BrunoWorkspacePathKind.ProcessEnvFile],
        ["environments", BrunoWorkspacePathKind.EnvironmentsFolder],
        [
            join("environments", "dev.yml"),
            BrunoWorkspacePathKind.GlobalEnvironmentFile,
        ],
        [join("environments", "other.txt"), undefined],
        [join("environments", "sub", "dev.yml"), undefined],
        [join("collections", "a", "workspace.yml"), undefined],
        [join("collections", "a", ".env"), undefined],
        ["README.md", undefined],
    ])("should classify '%s'", (relativePath, expected) => {
        expect(getBrunoWorkspacePathKind(root, join(root, relativePath))).toBe(
            expected,
        );
    });

    it("should not classify paths of other folders", () => {
        expect(
            getBrunoWorkspacePathKind(
                root,
                resolve("/projects/other/workspace.yml"),
            ),
        ).toBeUndefined();
    });
});
