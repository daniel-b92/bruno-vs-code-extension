import { describe, it, expect } from "@jest/globals";
import { createBrunoWorkspace } from "../_testingUtils";
import { BrunoWorkspace } from "./brunoWorkspace";

describe("BrunoWorkspace", () => {
    it("uses the name of the folder if the workspace has no name", () => {
        expect(new BrunoWorkspace("/projects/my-workspace").getName()).toBe(
            "my-workspace",
        );
        expect(
            new BrunoWorkspace("/projects/my-workspace", "Named").getName(),
        ).toBe("Named");
    });

    it("names the global environments after their files", () => {
        const workspace = createBrunoWorkspace({
            globalEnvironments: [{ name: "dev" }, { name: "prod" }],
        });

        expect(
            workspace.getEnvironments().map((e) => e.environmentName),
        ).toEqual(["dev", "prod"]);
    });

    it("resolves the inheritance of global environments", () => {
        const workspace = createBrunoWorkspace({
            globalEnvironments: [
                { name: "a", extends: "b" },
                { name: "b", extends: "c" },
                { name: "c" },
            ],
        });

        expect(workspace.getEnvironmentInheritanceChain("a")).toEqual([
            "b",
            "c",
        ]);
        expect(workspace.getEnvironmentsExtending("c")).toEqual(["b"]);
    });

    it("replaces and removes environments by their path", () => {
        const workspace = createBrunoWorkspace({
            globalEnvironments: [
                { name: "dev", variables: [{ key: "old", value: "1" }] },
            ],
        });
        const replacement = createBrunoWorkspace({
            globalEnvironments: [
                { name: "dev", variables: [{ key: "new", value: "2" }] },
            ],
        }).getEnvironments()[0].item;

        workspace.setEnvironment(replacement);

        expect(
            workspace
                .getEnvironments()
                .flatMap(({ item }) => item.getVariables().map((v) => v.key)),
        ).toEqual(["new"]);
        expect(workspace.removeEnvironment(replacement.getPath())).toBe(true);
        expect(workspace.getEnvironments()).toEqual([]);
    });

    it("returns copies of the stored data", () => {
        const workspace = createBrunoWorkspace({ processEnvKeys: ["A"] });

        workspace.getProcessEnvFile()?.variables.pop();
        workspace.getCollectionRootDirectories().push("/x");

        expect(workspace.getProcessEnvFile()?.variables).toHaveLength(1);
        expect(workspace.getCollectionRootDirectories()).toEqual([]);
    });
});
