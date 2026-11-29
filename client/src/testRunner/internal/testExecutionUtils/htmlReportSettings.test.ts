import { describe, it, expect, jest, afterEach } from "@jest/globals";
import { existsSync } from "fs";
import { join } from "path";
import { window, workspace } from "vscode";
import { useTemporaryDirectories } from "@global_shared/_testingUtils";
import { mockVsCodeSettings } from "../../../_testingUtils";
import {
    getHtmlReportLocation,
    getShowHtmlReportSetting,
    resolveConfiguredHtmlReportPath,
    shouldShowHtmlReport,
} from "./htmlReportSettings";

const pathKey = "bru-as-code.htmlReportPath";
const showKey = "bru-as-code.showHtmlReport";
const removedKey = "bru-as-code.alwaysShowHtmlReport";

afterEach(() => {
    jest.restoreAllMocks();
});

describe("getHtmlReportLocation", () => {
    const createTemporaryDirectory = useTemporaryDirectories();

    it("returns the configured path, ignoring surrounding whitespace", async () => {
        const directory = await createTemporaryDirectory();
        mockVsCodeSettings({
            [pathKey]: "  report.html ",
            [showKey]: "never",
        });

        expect(await getHtmlReportLocation(directory, directory)).toEqual({
            path: join(directory, "report.html"),
            isConfiguredByUser: true,
        });
    });

    it("warns about an invalid configured path and falls back to the storage directory", async () => {
        const directory = await createTemporaryDirectory();
        const showWarning = jest.spyOn(window, "showWarningMessage");
        mockVsCodeSettings({ [pathKey]: "report.txt" });

        const location = await getHtmlReportLocation(directory, directory);

        expect(location?.isConfiguredByUser).toBe(false);
        expect(showWarning.mock.calls[0][0]).toContain("'report.txt'");
    });

    it("stores the report in the storage directory, which is created if needed", async () => {
        const storageDir = join(await createTemporaryDirectory(), "storage");
        mockVsCodeSettings({ [pathKey]: "  " });

        const location = await getHtmlReportLocation("/first", storageDir);

        expect(location).toEqual({
            path: expect.stringMatching(/report-[0-9a-f]{12}\.html$/),
            isConfiguredByUser: false,
        });
        expect(location?.path.startsWith(storageDir)).toBe(true);
        expect(existsSync(storageDir)).toBe(true);
    });

    it("uses one report file per collection in the storage directory", async () => {
        const storageDir = await createTemporaryDirectory();
        mockVsCodeSettings({});

        const first = await getHtmlReportLocation("/first", storageDir);
        const second = await getHtmlReportLocation("/second", storageDir);

        expect(await getHtmlReportLocation("/first", storageDir)).toEqual(
            first,
        );
        expect(second?.path).not.toBe(first?.path);
    });

    it("returns nothing if no path is configured and reports are never shown", async () => {
        const storageDir = join(await createTemporaryDirectory(), "storage");
        mockVsCodeSettings({ [showKey]: "never" });

        expect(
            await getHtmlReportLocation("/collection", storageDir),
        ).toBeUndefined();
        expect(existsSync(storageDir)).toBe(false);
    });
});

describe("resolveConfiguredHtmlReportPath", () => {
    const createTemporaryDirectory = useTemporaryDirectories();

    it("keeps an absolute path", async () => {
        const path = join(await createTemporaryDirectory(), "report.html");

        expect(await resolveConfiguredHtmlReportPath(path, "/collection")).toBe(
            path,
        );
    });

    it("resolves a relative path against the collection root", async () => {
        const collectionRoot = await createTemporaryDirectory({
            "reports/.keep": "",
        });

        expect(
            await resolveConfiguredHtmlReportPath(
                "reports/report.html",
                collectionRoot,
            ),
        ).toBe(join(collectionRoot, "reports", "report.html"));
    });

    it.each(["report.txt", "report", "missing/report.html"])(
        "returns nothing for '%s'",
        async (configValue) => {
            expect(
                await resolveConfiguredHtmlReportPath(
                    configValue,
                    await createTemporaryDirectory(),
                ),
            ).toBeUndefined();
        },
    );
});

describe("getShowHtmlReportSetting", () => {
    it("shows reports on failure by default", () => {
        mockVsCodeSettings({});

        expect(getShowHtmlReportSetting()).toBe("onFailure");
    });

    it("prefers the configured value over the removed setting", () => {
        mockVsCodeSettings({ [showKey]: "never", [removedKey]: true });

        expect(getShowHtmlReportSetting()).toBe("never");
    });

    it.each([
        [true, "always"],
        [false, "onFailure"],
    ])(
        "falls back to the removed setting with value %s",
        (removedValue, expected) => {
            mockVsCodeSettings({ [removedKey]: removedValue });

            expect(getShowHtmlReportSetting()).toBe(expected);
        },
    );

    it.each([
        [{ workspaceFolderValue: true, workspaceValue: false }, "always"],
        [{ workspaceValue: false, globalValue: true }, "onFailure"],
        [{ workspaceValue: true, globalValue: false }, "always"],
    ])(
        "prefers the most specific scope of the removed setting: %j",
        (inspected, expected) => {
            jest.spyOn(workspace, "getConfiguration").mockReturnValue({
                inspect: (key: string) =>
                    key == removedKey ? inspected : undefined,
            } as never);

            expect(getShowHtmlReportSetting()).toBe(expected);
        },
    );
});

describe("shouldShowHtmlReport", () => {
    it.each([
        ["always", true, true],
        ["always", false, true],
        ["onFailure", true, false],
        ["onFailure", false, true],
        ["never", true, false],
        ["never", false, false],
    ])(
        "for setting '%s' and passed tests '%s' returns %s",
        (setting, testsPassed, expected) => {
            mockVsCodeSettings({ [showKey]: setting });

            expect(shouldShowHtmlReport(testsPassed)).toBe(expected);
        },
    );
});
