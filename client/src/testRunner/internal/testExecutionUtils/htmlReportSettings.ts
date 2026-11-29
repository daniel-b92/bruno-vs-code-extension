import { createHash } from "crypto";
import { mkdir } from "fs/promises";
import { dirname, extname, isAbsolute, join, resolve } from "path";
import { window, workspace, WorkspaceConfiguration } from "vscode";
import { checkIfPathExistsAsync } from "@global_shared";
import { HtmlReportLocation } from "../interfaces";

export const htmlReportPathConfigKey = "bru-as-code.htmlReportPath";

/**
 * @returns `undefined`, if no HTML report is needed (i.e. the user did not configure a path and does not want to see reports)
 */
export const getHtmlReportLocation = async (
    collectionRootDir: string,
    htmlReportStorageDir: string,
): Promise<HtmlReportLocation | undefined> => {
    const configValue = workspace
        .getConfiguration()
        .get<string>(htmlReportPathConfigKey)
        ?.trim();

    if (configValue) {
        const configuredPath = await resolveConfiguredHtmlReportPath(
            configValue,
            collectionRootDir,
        );

        if (configuredPath) {
            return { path: configuredPath, isConfiguredByUser: true };
        }

        window.showWarningMessage(
            `Configured HTML report path '${configValue}' is invalid or missing. The report will not be saved to that path.`,
        );
    }

    if (getShowHtmlReportSetting() == "never") {
        return undefined;
    }

    await mkdir(htmlReportStorageDir, { recursive: true });

    // Keep only the last report per collection.
    const collectionHash = createHash("sha1")
        .update(collectionRootDir)
        .digest("hex")
        .slice(0, 12);

    return {
        path: join(htmlReportStorageDir, `report-${collectionHash}.html`),
        isConfiguredByUser: false,
    };
};

export const resolveConfiguredHtmlReportPath = async (
    configValue: string,
    collectionRootDir: string,
) => {
    if (extname(configValue) != ".html") {
        return undefined;
    }

    const absolutePath = isAbsolute(configValue)
        ? configValue
        : resolve(collectionRootDir, configValue);

    return (await checkIfPathExistsAsync(dirname(absolutePath)))
        ? absolutePath
        : undefined;
};

type ShowHtmlReportSetting = "always" | "onFailure" | "never";

const showHtmlReportConfigKey = "bru-as-code.showHtmlReport";
const removedAlwaysShowHtmlReportConfigKey = "bru-as-code.alwaysShowHtmlReport";

export const getShowHtmlReportSetting = (): ShowHtmlReportSetting => {
    const config = workspace.getConfiguration();

    if (hasExplicitValue(config.inspect(showHtmlReportConfigKey))) {
        return config.get<ShowHtmlReportSetting>(
            showHtmlReportConfigKey,
            "onFailure",
        );
    }

    // Migration: The removed setting is no longer registered, but configured values can still be read.
    // Only an explicit `true` differs from the new default.
    const removedSetting = config.inspect<boolean>(
        removedAlwaysShowHtmlReportConfigKey,
    );

    return [
        removedSetting?.workspaceFolderValue,
        removedSetting?.workspaceValue,
        removedSetting?.globalValue,
    ].find((value) => value !== undefined) === true
        ? "always"
        : "onFailure";
};

const hasExplicitValue = (
    inspected: ReturnType<WorkspaceConfiguration["inspect"]>,
) =>
    inspected?.workspaceFolderValue !== undefined ||
    inspected?.workspaceValue !== undefined ||
    inspected?.globalValue !== undefined;

export const shouldShowHtmlReport = (testsPassed: boolean) => {
    const setting = getShowHtmlReportSetting();

    return setting == "always" || (setting == "onFailure" && !testsPassed);
};
