import { LanguageFeatureSettings } from "../languageFeatures/fileTypeLanguageFeatures";

/** Creates the settings of the language features, as they are provided by the server. */
export function createLanguageFeatureSettings({
    sequencePrefixEnabled = false,
    configuredEnvironmentName,
}: {
    sequencePrefixEnabled?: boolean;
    configuredEnvironmentName?: string;
} = {}): LanguageFeatureSettings {
    return {
        getConfiguredTestEnvironment: async () => configuredEnvironmentName,
        isPrefixingNamesWithSequenceEnabled: async () => sequencePrefixEnabled,
    };
}
