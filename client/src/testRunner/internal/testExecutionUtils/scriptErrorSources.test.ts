import { describe, it, expect } from "@jest/globals";
import { join } from "path";
import { ScriptType } from "@global_shared";
import { useTemporaryDirectories } from "@global_shared/_testingUtils";
import { createScriptErrorSourceFinder } from "./scriptErrorSources";

describe("createScriptErrorSourceFinder", () => {
    const createTemporaryDirectory = useTemporaryDirectories();
    const message = "'foo' is not defined";

    it("finds a single-line script of the collection", async () => {
        const root = await createTemporaryDirectory({
            "opencollection.yml": [
                "opencollection: 1.0.0",
                "request:",
                "  scripts:",
                "    - type: before-request",
                "      code: foo",
            ].join("\n"),
        });

        const find = createScriptErrorSourceFinder(
            cliOutput("opencollection.yml", message),
            root,
        );

        expect(
            find("folder/request.yml", message, ScriptType.BeforeRequest),
        ).toEqual({
            level: "collection",
            relativePath: "opencollection.yml",
            absolutePath: join(root, "opencollection.yml"),
            line: 5,
        });
    });

    it("finds a block script of a folder by its script type", async () => {
        const root = await createTemporaryDirectory({
            "folder/folder.yml": [
                "info:",
                "  name: folder",
                "  type: folder",
                "request:",
                "  scripts:",
                "    - type: before-request",
                "      code: bar();",
                "    - type: tests",
                "      code: |-",
                "        foo();",
            ].join("\n"),
        });

        const find = createScriptErrorSourceFinder(
            cliOutput(join("folder", "folder.yml"), message),
            root,
        );

        expect(
            find("folder/nested/request.yml", message, ScriptType.Tests),
        ).toMatchObject({
            level: "folder",
            relativePath: "folder/folder.yml",
            line: 10,
        });
    });

    it("finds a script of a request in the bru format", async () => {
        const root = await createTemporaryDirectory({
            "request.bru": [
                "meta {",
                "  name: request",
                "  type: http",
                "}",
                "",
                "script:post-response {",
                "  foo();",
                "}",
            ].join("\n"),
        });

        const find = createScriptErrorSourceFinder(
            cliOutput("request.bru", message),
            root,
        );

        expect(
            find("request.bru", message, ScriptType.AfterResponse),
        ).toMatchObject({ level: "request", line: 7 });
    });

    it("omits the line, if the script block can't be determined", async () => {
        const root = await createTemporaryDirectory({
            "opencollection.yml": [
                "opencollection: 1.0.0",
                "request:",
                "  scripts:",
                "    - type: before-request",
                '      code: "foo"',
            ].join("\n"),
        });

        const find = createScriptErrorSourceFinder(
            cliOutput("opencollection.yml", message),
            root,
        );

        expect(
            find("request.yml", message, ScriptType.BeforeRequest),
        ).toMatchObject({ level: "collection", line: undefined });
    });

    it("handles colors, Windows line breaks and messages with multiple lines", async () => {
        const root = await createTemporaryDirectory({
            "collection.bru": "",
        });
        const output = `\u001b[31m   ✕ \u001b[39m\n${cliOutput("collection.bru", "first\nsecond")}`;

        const find = createScriptErrorSourceFinder(
            output.replace(/\n/g, "\r\n"),
            root,
        );

        expect(
            find("request.bru", "first\r\nsecond", ScriptType.Tests),
        ).toMatchObject({ level: "collection" });
    });

    it("ignores files, whose scripts are not executed for the request", async () => {
        const root = await createTemporaryDirectory({
            "other/folder.yml": "",
            "other.yml": "",
            "folder/opencollection.yml": "",
        });
        const output = [
            "other/folder.yml",
            "other.yml",
            "folder/opencollection.yml",
        ]
            .map((file) => cliOutput(file, message))
            .join("");

        const find = createScriptErrorSourceFinder(output, root);

        expect(
            find("folder/request.yml", message, ScriptType.BeforeRequest),
        ).toBeUndefined();
    });

    it("does not guess, if multiple scripts of the request reported the same error", async () => {
        const root = await createTemporaryDirectory({
            "opencollection.yml": "",
            "folder/folder.yml": "",
        });

        const find = createScriptErrorSourceFinder(
            cliOutput("opencollection.yml", message) +
                cliOutput("folder/folder.yml", message),
            root,
        );

        expect(
            find("folder/request.yml", message, ScriptType.BeforeRequest),
        ).toBeUndefined();
    });

    it("does not find a source for other errors", async () => {
        const root = await createTemporaryDirectory({
            "opencollection.yml": "",
        });

        const find = createScriptErrorSourceFinder(
            cliOutput("opencollection.yml", `${message} here`),
            root,
        );

        expect(
            find("request.yml", message, ScriptType.BeforeRequest),
        ).toBeUndefined();
    });
});

/** Like the output of the Bruno CLI for a script error. */
function cliOutput(filePath: string, errorMessage: string) {
    return [
        "",
        `File: ${filePath}`,
        "",
        "  4 |    - type: before-request",
        "> 5 |      code: foo",
        "  6 |  ",
        "",
        `ReferenceError: ${errorMessage}`,
        `    at /collection/${filePath}:5:1`,
        "",
        "",
    ].join("\n");
}
