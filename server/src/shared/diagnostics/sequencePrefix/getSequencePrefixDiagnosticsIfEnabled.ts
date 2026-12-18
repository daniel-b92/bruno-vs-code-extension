import { BrunoFileType } from "@global_shared";
import { getSequencePrefixDiagnostic } from "./getSequencePrefixDiagnostic";

/** Only reports names that do not match the sequence if the user has enabled prefixing names with their sequence. */
export function getSequencePrefixDiagnosticsIfEnabled({
    enabled,
    filePath,
    content,
    fileType,
}: {
    enabled: boolean;
    filePath: string;
    content: string;
    fileType: BrunoFileType;
}) {
    if (!enabled) {
        return [];
    }

    const diagnostic = getSequencePrefixDiagnostic({
        filePath,
        content,
        fileType,
    });

    return diagnostic ? [diagnostic] : [];
}
