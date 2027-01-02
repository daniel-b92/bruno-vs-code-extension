import { RelevantWithinAuthBlockDiagnosticCode } from "./relevantWithinAuthBlockDiagnosticCodeEnum";
import { RelevantWithinMetaBlockDiagnosticCode } from "./relevantWithinMetaBlockDiagnosticCodeEnum";
import { RelevantWithinMethodBlockDiagnosticCode } from "./relevantWithinMethodBlockDiagnosticCodeEnum";
import { NonBlockSpecificDiagnosticCode } from "./nonBlockSpecificDiagnosticCodeEnum";
import { RelevantWithinBodyBlockDiagnosticCode } from "./relevantWithinBodyBlockDiagnosticCodeEnum";
import { RelevantWithinAuthModeBlockDiagnosticCode } from "./relevantWithinAuthModeBlockDiagnosticCodeEnum";
import { RelevantWithinSettingsBlockDiagnosticCode } from "./relevantWithinSettingsBlockDiagnosticCodeEnum";
import { RelevantWithinEnvironmentFileDiagnosticCode } from "./relevantWithinEnvironmentFileDiagnosticCodeEnum";
import { RelevantWithinAppBlockDiagnosticCode } from "./relevantWithinAppBlockDiagnosticCodeEnum";
import { RelevantWithinCodeBlockDiagnosticCode } from "./relevantWithinCodeBlockDiagnosticCodeEnum";
import { RelevantWithinGrpcBodyBlockDiagnosticCode } from "./relevantWithinGrpcBodyBlockDiagnosticCodeEnum";
import { RelevantWithinWsBodyBlockDiagnosticCode } from "./relevantWithinWsBodyBlockDiagnosticCodeEnum";
import { RelevantWithinAssertBlockDiagnosticCode } from "./relevantWithinAssertBlockDiagnosticCodeEnum";

it("uses each Bru diagnostic code only once across all enums", () => {
    const codes = [
        ...Object.values(RelevantWithinAuthBlockDiagnosticCode),
        ...Object.values(RelevantWithinMetaBlockDiagnosticCode),
        ...Object.values(RelevantWithinMethodBlockDiagnosticCode),
        ...Object.values(NonBlockSpecificDiagnosticCode),
        ...Object.values(RelevantWithinBodyBlockDiagnosticCode),
        ...Object.values(RelevantWithinAuthModeBlockDiagnosticCode),
        ...Object.values(RelevantWithinSettingsBlockDiagnosticCode),
        ...Object.values(RelevantWithinEnvironmentFileDiagnosticCode),
        ...Object.values(RelevantWithinAppBlockDiagnosticCode),
        ...Object.values(RelevantWithinCodeBlockDiagnosticCode),
        ...Object.values(RelevantWithinGrpcBodyBlockDiagnosticCode),
        ...Object.values(RelevantWithinWsBodyBlockDiagnosticCode),
        ...Object.values(RelevantWithinAssertBlockDiagnosticCode),
    ];

    const duplicates = codes.filter(
        (code, index) => codes.indexOf(code) !== index,
    );
    expect(duplicates).toEqual([]);
});
