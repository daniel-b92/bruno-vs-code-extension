import {
    BrunoCollectionSettingsFile,
    BrunoFolderSettingsFile,
    BrunoRequestFile,
    CollectionDirectory,
    CollectionFormat,
    Position,
    Range,
} from "@global_shared";
import {
    absolutePath,
    ParsedCollectionFile,
} from "@global_shared/_testingUtils";
import { join } from "path";
import { pathToFileURL } from "url";
import { Hover, MarkupContent } from "vscode-languageserver";
import {
    CURSOR,
    requestHover,
    TestFile,
    toTestFile,
} from "../_testingUtils/languageRequestTestUtils";

const root = absolutePath("collection");
const { Bru, Yaml } = CollectionFormat;

describe.each([Bru, Yaml])("Hover on an inherited auth (%s)", (format) => {
    it("should show the path, the line, the mode and the fields of the auth", () => {
        const hover = hoverForRequest(
            format,
            ["users"],
            [
                folder(format, "users", {
                    mode: "bearer",
                    fields: { token: "{{accessToken}}" },
                }),
            ],
        );
        const settingsPath = getSettingsPath(format, "users");
        const link = `${pathToFileURL(settingsPath).href}#L${format == Bru ? 2 : 3}`;

        expect(getMarkdown(hover)).toBe(
            `Inherited from [\`${join("users", `folder.${getExtension(format)}`)}\`](${link})\n\nMode: \`bearer\`\n\n\`\`\`\ntoken: {{accessToken}}\n\`\`\``,
        );
    });

    it("should be shown for the range of the value", () => {
        const source = requestFile(format, []);

        const hover = requestHover(format, source);

        const { line, character } = source.position as Position;
        expect(hover?.range).toEqual(
            new Range(
                new Position(line, character),
                new Position(line, character + "inherit".length),
            ),
        );
    });

    it("should use the auth of the nearest folder that defines one", () => {
        const hover = hoverForRequest(
            format,
            ["a", "b"],
            [
                folder(format, "a", bearer("outer")),
                folder(format, join("a", "b"), bearer("inner")),
                collectionSettings(format, bearer("collection")),
            ],
        );

        expect(getMarkdown(hover)).toContain("token: inner");
    });

    it("should skip folders that inherit the auth themselves", () => {
        const hover = hoverForRequest(
            format,
            ["a", "b"],
            [
                folder(format, "a", bearer("outer")),
                folder(format, join("a", "b"), { mode: "inherit" }),
            ],
        );

        expect(getMarkdown(hover)).toContain("token: outer");
    });

    it("should skip folders without settings file", () => {
        const hover = hoverForRequest(
            format,
            ["a", "b"],
            [
                folder(format, "a", bearer("outer")),
                { item: new CollectionDirectory(join(root, "a", "b")) },
            ],
        );

        expect(getMarkdown(hover)).toContain("token: outer");
    });

    it("should use the auth of the collection for a request in the root directory", () => {
        const hover = hoverForRequest(
            format,
            [],
            [collectionSettings(format, bearer("collection"))],
        );

        expect(getMarkdown(hover)).toContain("token: collection");
    });

    it("should use the auth of the collection, if all folders are skipped", () => {
        const hover = hoverForRequest(
            format,
            ["users"],
            [
                folder(format, "users", { mode: "inherit" }),
                collectionSettings(format, bearer("collection")),
            ],
        );

        expect(getMarkdown(hover)).toContain("token: collection");
    });

    it.each([
        ["defines no auth", undefined],
        ["sets the invalid mode `inherit`", { mode: "inherit" }],
    ])("should show that there is no auth, if the collection %s", (_, auth) => {
        const hover = hoverForRequest(
            format,
            [],
            [collectionSettings(format, auth)],
        );

        expectNoAuth(hover, format, "");
    });

    it("should show that there is no auth, if there is no collection settings file", () => {
        const hover = hoverForRequest(format, ["users"], []);

        expect(getMarkdown(hover)).toBe(
            "Inherited from the collection: no auth",
        );
    });

    it("should be resolved from the parent folder for folder settings files", () => {
        const hover = requestHover(
            format,
            folderSource(format, "users/admin"),
            [
                folder(format, "users", bearer("parent")),
                folder(format, join("users", "admin"), bearer("own")),
            ],
        );

        expect(getMarkdown(hover)).toContain("token: parent");
    });

    it("should not be shown for a collection settings file", () => {
        const source = toTestFile({
            item: new BrunoCollectionSettingsFile(getSettingsPath(format, "")),
            content: getSettingsContent(format, { mode: "inherit" }, true),
        });

        expect(requestHover(format, source)).toBeUndefined();
    });

    it("should not be shown for another auth value", () => {
        const source =
            format == Bru
                ? bruRequest("get", "§bearer")
                : yamlRequest("http", "§none");

        expect(requestHover(format, source)).toBeUndefined();
    });
});

describe("Hover on an inherited auth in a Bru file", () => {
    it.each(["get", "post", "ws", "grpc"])(
        "should be shown in the `%s` block of a request",
        (blockName) => {
            const hover = requestHover(Bru, bruRequest(blockName, "§inherit"));

            expect(getMarkdown(hover)).toContain("Inherited from");
        },
    );

    it("should not be shown for a disabled mode in a folder settings file", () => {
        const source = toTestFile({
            item: new BrunoFolderSettingsFile(getSettingsPath(Bru, "users")),
            content: `auth {\n  ~mode: ${CURSOR}inherit\n}\n`,
        });

        expect(requestHover(Bru, source)).toBeUndefined();
    });

    // In Yaml, there is no mode `none`, but an auth that is left out (see the tests for Yaml files).
    it("should show that there is no auth, if a folder sets the mode `none`", () => {
        const hover = hoverForRequest(
            Bru,
            ["users"],
            [
                folder(Bru, "users", { mode: "none" }),
                collectionSettings(Bru, bearer("collection")),
            ],
        );

        expectNoAuth(hover, Bru, "users");
    });

    it("should show that there is no auth, if the collection sets the mode `none`", () => {
        const hover = hoverForRequest(
            Bru,
            [],
            [collectionSettings(Bru, { mode: "none" })],
        );

        expectNoAuth(hover, Bru, "");
    });

    it("should skip folders without an `auth` block", () => {
        const hover = hoverForRequest(
            Bru,
            ["users"],
            [
                folder(Bru, "users", undefined),
                collectionSettings(Bru, bearer("collection")),
            ],
        );

        expect(getMarkdown(hover)).toContain("token: collection");
    });

    it("should show that there is no auth for an `auth` block without mode", () => {
        const hover = hoverForRequest(
            Bru,
            ["users"],
            [
                {
                    item: folderItem(Bru, "users"),
                    content: "auth {\n}\n",
                },
                collectionSettings(Bru, bearer("collection")),
            ],
        );

        expect(getMarkdown(hover)).toContain("folder.bru");
        expect(getMarkdown(hover)).toContain("no auth");
    });

    it("should show a mode with a typo as written, without fields", () => {
        const hover = hoverForRequest(
            Bru,
            ["users"],
            [folder(Bru, "users", { mode: "bearr" })],
        );

        expect(getMarkdown(hover)).toContain("Mode: `bearr`");
        expect(getMarkdown(hover)).not.toContain("```");
    });
});

describe("Hover on an inherited auth in a Yaml file", () => {
    it.each(["http", "graphql", "websocket"])(
        "should be shown in the `%s` section of a request",
        (section) => {
            const hover = requestHover(Yaml, yamlRequest(section, "§inherit"));

            expect(getMarkdown(hover)).toContain("Inherited from");
        },
    );

    it("should show that there is no auth for a folder without auth", () => {
        const hover = hoverForRequest(
            Yaml,
            ["users"],
            [
                folder(Yaml, "users", undefined),
                collectionSettings(Yaml, bearer("collection")),
            ],
        );
        const settingsPath = getSettingsPath(Yaml, "users");

        expect(getMarkdown(hover)).toBe(
            `Inherited from [\`${join("users", "folder.yml")}\`](${pathToFileURL(settingsPath).href}): no auth`,
        );
    });

    it("should show that there is no auth for an invalid auth type", () => {
        const hover = hoverForRequest(
            Yaml,
            ["users"],
            [
                folder(Yaml, "users", { mode: "bearr" }),
                collectionSettings(Yaml, bearer("collection")),
            ],
        );

        expect(getMarkdown(hover)).toContain("folder.yml");
        expect(getMarkdown(hover)).toContain("no auth");
    });

    it("should still show the hover for the `auth` key", () => {
        const source = toTestFile({
            item: new BrunoRequestFile(join(root, "request.yml")),
            content: `http:\n  method: GET\n  au${CURSOR}th: inherit\n`,
        });

        const hover = requestHover(Yaml, source);

        expect(hover).toBeDefined();
        expect(getMarkdown(hover)).not.toContain("Inherited from");
    });
});

interface Auth {
    mode: string;
    fields?: Record<string, string>;
}

function bearer(token: string): Auth {
    return { mode: "bearer", fields: { token } };
}

function getExtension(format: CollectionFormat) {
    return format == Bru ? "bru" : "yml";
}

/** An empty relative folder path stands for the collection root directory. */
function getSettingsPath(format: CollectionFormat, folderPath: string) {
    const fileName =
        folderPath != ""
            ? `folder.${getExtension(format)}`
            : format == Bru
              ? "collection.bru"
              : "opencollection.yml";

    return join(root, folderPath, fileName);
}

/** Without an auth, the content is the one of a settings file that doesn't define any. */
function getSettingsContent(
    format: CollectionFormat,
    auth: Auth | undefined,
    withCursor = false,
) {
    const mode = `${withCursor ? CURSOR : ""}${auth?.mode}`;
    const fields = Object.entries(auth?.fields ?? {});

    if (format == Bru) {
        if (!auth) {
            return "meta {\n  name: folder\n}\n";
        }

        const modeBlock = `auth {\n  mode: ${mode}\n}\n`;

        return fields.length == 0
            ? modeBlock
            : `${modeBlock}\nauth:${auth.mode} {\n${fields.map(([key, value]) => `  ${key}: ${value}\n`).join("")}}\n`;
    }

    if (!auth) {
        return "info:\n  name: folder\n";
    }

    return auth.mode == "inherit"
        ? `request:\n  auth: ${mode}\n`
        : `request:\n  auth:\n    type: ${mode}\n${fields.map(([key, value]) => `    ${key}: "${value}"\n`).join("")}`;
}

function folderItem(format: CollectionFormat, folderPath: string) {
    return new CollectionDirectory(
        join(root, folderPath),
        getSettingsPath(format, folderPath),
    );
}

function folder(
    format: CollectionFormat,
    folderPath: string,
    auth: Auth | undefined,
) {
    return {
        item: folderItem(format, folderPath),
        content: getSettingsContent(format, auth),
    };
}

function collectionSettings(format: CollectionFormat, auth: Auth | undefined) {
    return folder(format, "", auth);
}

function folderSource(format: CollectionFormat, folderPath: string) {
    return toTestFile({
        item: new BrunoFolderSettingsFile(getSettingsPath(format, folderPath)),
        content: getSettingsContent(format, { mode: "inherit" }, true),
    });
}

function bruRequest(blockName: string, auth: string, folderPath = "") {
    return toTestFile({
        item: new BrunoRequestFile(join(root, folderPath, "request.bru")),
        content: `${blockName} {\n  url: localhost\n  auth: ${auth.replace("§", CURSOR)}\n}\n`,
    });
}

function yamlRequest(section: string, auth: string, folderPath = "") {
    return toTestFile({
        item: new BrunoRequestFile(join(root, folderPath, "request.yml")),
        content: `${section}:\n  url: localhost\n  auth: ${auth.replace("§", CURSOR)}\n`,
    });
}

/** A request with an inherited auth and the cursor on it. */
function requestFile(
    format: CollectionFormat,
    folderNames: string[],
): TestFile {
    return format == Bru
        ? bruRequest("get", "§inherit", join(...folderNames))
        : yamlRequest("http", "§inherit", join(...folderNames));
}

function hoverForRequest(
    format: CollectionFormat,
    folderNames: string[],
    otherFiles: ParsedCollectionFile[],
) {
    return requestHover(format, requestFile(format, folderNames), otherFiles);
}

function expectNoAuth(
    hover: Hover | undefined,
    format: CollectionFormat,
    folderPath: string,
) {
    expect(getMarkdown(hover)).toContain(
        pathToFileURL(getSettingsPath(format, folderPath)).href,
    );
    expect(getMarkdown(hover)).toMatch(/: no auth$/);
}

function getMarkdown(hover: Hover | undefined) {
    return (hover?.contents as MarkupContent | undefined)?.value;
}
