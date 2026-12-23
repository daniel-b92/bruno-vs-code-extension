import { describe, it, expect } from "@jest/globals";
import { join } from "path";
import { ScriptType } from "@global_shared";
import { useTemporaryDirectories } from "@global_shared/_testingUtils";
import { createScriptSourceFinder } from "./scriptSources";

describe("createScriptSourceFinder", () => {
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

        const find = createScriptSourceFinder(
            cliOutput("opencollection.yml", message),
            root,
        );

        expect(
            find.findSourceOfScriptError(
                "folder/request.yml",
                message,
                ScriptType.BeforeRequest,
            ),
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

        const find = createScriptSourceFinder(
            cliOutput(join("folder", "folder.yml"), message),
            root,
        );

        expect(
            find.findSourceOfScriptError(
                "folder/nested/request.yml",
                message,
                ScriptType.Tests,
            ),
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

        const find = createScriptSourceFinder(
            cliOutput("request.bru", message),
            root,
        );

        expect(
            find.findSourceOfScriptError(
                "request.bru",
                message,
                ScriptType.AfterResponse,
            ),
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

        const find = createScriptSourceFinder(
            cliOutput("opencollection.yml", message),
            root,
        );

        expect(
            find.findSourceOfScriptError(
                "request.yml",
                message,
                ScriptType.BeforeRequest,
            ),
        ).toMatchObject({ level: "collection", line: undefined });
    });

    it("handles colors, Windows line breaks and messages with multiple lines", async () => {
        const root = await createTemporaryDirectory({
            "collection.bru": "",
        });
        const output = `\u001b[31m   ✕ \u001b[39m\n${cliOutput("collection.bru", "first\nsecond")}`;

        const find = createScriptSourceFinder(
            output.replace(/\n/g, "\r\n"),
            root,
        );

        expect(
            find.findSourceOfScriptError(
                "request.bru",
                "first\r\nsecond",
                ScriptType.Tests,
            ),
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

        const find = createScriptSourceFinder(output, root);

        expect(
            find.findSourceOfScriptError(
                "folder/request.yml",
                message,
                ScriptType.BeforeRequest,
            ),
        ).toBeUndefined();
    });

    it("does not guess, if multiple scripts of the request reported the same error", async () => {
        const root = await createTemporaryDirectory({
            "opencollection.yml": "",
            "folder/folder.yml": "",
        });

        const find = createScriptSourceFinder(
            cliOutput("opencollection.yml", message) +
                cliOutput("folder/folder.yml", message),
            root,
        );

        expect(
            find.findSourceOfScriptError(
                "folder/request.yml",
                message,
                ScriptType.BeforeRequest,
            ),
        ).toBeUndefined();
    });

    it("does not find sources, if the format of the request file is unknown", async () => {
        const root = await createTemporaryDirectory({
            "collection.bru": 'tests {\n  test("is ok", () => {});\n}',
            "request.txt": "",
        });

        const finder = createScriptSourceFinder(
            cliOutput("request.txt", message),
            root,
        );

        expect(
            finder.findSourceOfScriptError(
                "request.txt",
                message,
                ScriptType.Tests,
            ),
        ).toBeUndefined();
        expect(
            finder.findSharedSourceOfTest(
                "request.txt",
                "is ok",
                ScriptType.Tests,
            ),
        ).toBeUndefined();
    });

    it("does not find a source for other errors", async () => {
        const root = await createTemporaryDirectory({
            "opencollection.yml": "",
        });

        const find = createScriptSourceFinder(
            cliOutput("opencollection.yml", `${message} here`),
            root,
        );

        expect(
            find.findSourceOfScriptError(
                "request.yml",
                message,
                ScriptType.BeforeRequest,
            ),
        ).toBeUndefined();
    });

    describe("findSharedSourceOfTest", () => {
        it("finds the line of a test of the collection", async () => {
            const root = await createTemporaryDirectory({
                "opencollection.yml": [
                    "opencollection: 1.0.0",
                    "request:",
                    "  scripts:",
                    "    - type: tests",
                    "      code: |-",
                    "        const a = 1;",
                    '        test("is ok", () => {});',
                ].join("\n"),
                "folder/request.yml": "info:\n  type: http",
            });

            const finder = createScriptSourceFinder("", root);

            expect(
                finder.findSharedSourceOfTest(
                    "folder/request.yml",
                    "is ok",
                    ScriptType.Tests,
                ),
            ).toEqual({
                level: "collection",
                relativePath: "opencollection.yml",
                absolutePath: join(root, "opencollection.yml"),
                line: 7,
            });
            // The same name in a script of another type does not count.
            expect(
                finder.findSharedSourceOfTest(
                    "folder/request.yml",
                    "is ok",
                    ScriptType.AfterResponse,
                ),
            ).toBeUndefined();
        });

        it("finds a test of a folder in the bru format", async () => {
            const root = await createTemporaryDirectory({
                "a/folder.bru": [
                    "script:post-response {",
                    '  test("is ok", () => {});',
                    "}",
                ].join("\n"),
                "a/b/request.bru": "meta {\n  type: http\n}",
            });

            const finder = createScriptSourceFinder("", root);

            expect(
                finder.findSharedSourceOfTest(
                    "a/b/request.bru",
                    "is ok",
                    ScriptType.AfterResponse,
                ),
            ).toMatchObject({ level: "folder", line: 2 });
        });

        it("only returns a source, if a single shared file defines the test", async () => {
            const testsBlock = (...names: string[]) =>
                [
                    "tests {",
                    ...names.map((name) => `  test("${name}", () => {});`),
                    "}",
                ].join("\n");
            const root = await createTemporaryDirectory({
                "collection.bru": testsBlock("in two files", "in request too"),
                "a/folder.bru": testsBlock("in two files", "twice", "twice"),
                "other/folder.bru": testsBlock("not executed"),
                "a/request.bru": testsBlock("in request too", "in request"),
            });

            const finder = createScriptSourceFinder("", root);
            const find = (name: string) =>
                finder.findSharedSourceOfTest(
                    "a/request.bru",
                    name,
                    ScriptType.Tests,
                );

            expect(find("in two files")).toBeUndefined();
            expect(find("in request too")).toBeUndefined();
            expect(find("in request")).toBeUndefined();
            expect(find("not executed")).toBeUndefined();
            expect(find("unknown")).toBeUndefined();
            expect(find("twice")).toMatchObject({
                level: "folder",
                line: undefined,
            });
        });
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
