import {
    appFileSpecificBlocks,
    isParamsBlock,
    isVarsBlockInEnvironmentFile,
    isVarsBlockInRequestFile,
    Oauth2AdditionalParamsBlockNames,
    RequestFileBlockName,
} from "../../../../..";

export function doesDictionaryBlockSupportMultilineValues(
    dictionaryBlockName: string,
) {
    return (
        isVarsBlockInRequestFile(dictionaryBlockName) ||
        isVarsBlockInEnvironmentFile(dictionaryBlockName) ||
        isParamsBlock(dictionaryBlockName) ||
        (Object.values(Oauth2AdditionalParamsBlockNames) as string[]).includes(
            dictionaryBlockName,
        ) ||
        (
            [
                RequestFileBlockName.Headers,
                RequestFileBlockName.Metadata,
                RequestFileBlockName.Assertions,
                RequestFileBlockName.OAuth1Auth,
                RequestFileBlockName.App,
                appFileSpecificBlocks.app,
                RequestFileBlockName.MultipartFormBody,
                RequestFileBlockName.FormUrlEncodedBody,
                RequestFileBlockName.FileOrBinaryBody,
                RequestFileBlockName.GrpcBody,
                RequestFileBlockName.WsBody,
            ] as string[]
        ).includes(dictionaryBlockName)
    );
}
