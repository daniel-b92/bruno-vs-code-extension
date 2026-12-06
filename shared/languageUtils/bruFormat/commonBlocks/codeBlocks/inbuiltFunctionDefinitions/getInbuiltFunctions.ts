import {
    InbuiltFunctionIdentifier,
    VariableReferenceType,
    InbuiltFunctionBaseIdentifierEnum,
    InbuiltFunctionName,
    BrunoVariableType,
    VariableAvailabilityScope,
    VariableAvailabilityScopes,
} from "../../../../..";

export function getInbuiltFunctions(): {
    [identifier in InbuiltFunctionName]: {
        identifier: InbuiltFunctionIdentifier;
        referenceType: VariableReferenceType;
        variableType: BrunoVariableType;
        scope?: VariableAvailabilityScope;
    };
} {
    return {
        [InbuiltFunctionName.GetGlobalEnvVar]: {
            identifier: {
                baseIdentifier: InbuiltFunctionBaseIdentifierEnum.Bru,
                functionName: InbuiltFunctionName.GetGlobalEnvVar,
            },
            referenceType: VariableReferenceType.Read,
            variableType: BrunoVariableType.Global,
            scope: VariableAvailabilityScopes.Global,
        },
        [InbuiltFunctionName.HasGlobalEnvVar]: {
            identifier: {
                baseIdentifier: InbuiltFunctionBaseIdentifierEnum.Bru,
                functionName: InbuiltFunctionName.HasGlobalEnvVar,
            },
            referenceType: VariableReferenceType.Read,
            variableType: BrunoVariableType.Global,
            scope: VariableAvailabilityScopes.Global,
        },
        [InbuiltFunctionName.SetGlobalEnvVar]: {
            identifier: {
                baseIdentifier: InbuiltFunctionBaseIdentifierEnum.Bru,
                functionName: InbuiltFunctionName.SetGlobalEnvVar,
            },
            referenceType: VariableReferenceType.Write,
            variableType: BrunoVariableType.Global,
            scope: VariableAvailabilityScopes.Global,
        },
        [InbuiltFunctionName.DeleteGlobalEnvVar]: {
            identifier: {
                baseIdentifier: InbuiltFunctionBaseIdentifierEnum.Bru,
                functionName: InbuiltFunctionName.DeleteGlobalEnvVar,
            },
            referenceType: VariableReferenceType.Delete,
            variableType: BrunoVariableType.Global,
            scope: VariableAvailabilityScopes.Global,
        },
        [InbuiltFunctionName.GetEnvVar]: {
            identifier: {
                baseIdentifier: InbuiltFunctionBaseIdentifierEnum.Bru,
                functionName: InbuiltFunctionName.GetEnvVar,
            },
            referenceType: VariableReferenceType.Read,
            variableType: BrunoVariableType.Environment,
            scope: VariableAvailabilityScopes.Collection,
        },
        [InbuiltFunctionName.HasEnvVar]: {
            identifier: {
                baseIdentifier: InbuiltFunctionBaseIdentifierEnum.Bru,
                functionName: InbuiltFunctionName.HasEnvVar,
            },
            referenceType: VariableReferenceType.Read,
            variableType: BrunoVariableType.Environment,
            scope: VariableAvailabilityScopes.Collection,
        },
        [InbuiltFunctionName.SetEnvVar]: {
            identifier: {
                baseIdentifier: InbuiltFunctionBaseIdentifierEnum.Bru,
                functionName: InbuiltFunctionName.SetEnvVar,
            },
            referenceType: VariableReferenceType.Write,
            variableType: BrunoVariableType.Environment,
            scope: VariableAvailabilityScopes.Collection,
        },
        [InbuiltFunctionName.DeleteEnvVar]: {
            identifier: {
                baseIdentifier: InbuiltFunctionBaseIdentifierEnum.Bru,
                functionName: InbuiltFunctionName.DeleteEnvVar,
            },
            referenceType: VariableReferenceType.Delete,
            variableType: BrunoVariableType.Environment,
            scope: VariableAvailabilityScopes.Collection,
        },
        [InbuiltFunctionName.GetVar]: {
            identifier: {
                baseIdentifier: InbuiltFunctionBaseIdentifierEnum.Bru,
                functionName: InbuiltFunctionName.GetVar,
            },
            referenceType: VariableReferenceType.Read,
            variableType: BrunoVariableType.Runtime,
        },
        [InbuiltFunctionName.HasVar]: {
            identifier: {
                baseIdentifier: InbuiltFunctionBaseIdentifierEnum.Bru,
                functionName: InbuiltFunctionName.HasVar,
            },
            referenceType: VariableReferenceType.Read,
            variableType: BrunoVariableType.Runtime,
        },
        [InbuiltFunctionName.SetVar]: {
            identifier: {
                baseIdentifier: InbuiltFunctionBaseIdentifierEnum.Bru,
                functionName: InbuiltFunctionName.SetVar,
            },
            referenceType: VariableReferenceType.Write,
            variableType: BrunoVariableType.Runtime,
            scope: VariableAvailabilityScopes.Collection,
        },
        [InbuiltFunctionName.DeleteVar]: {
            identifier: {
                baseIdentifier: InbuiltFunctionBaseIdentifierEnum.Bru,
                functionName: InbuiltFunctionName.DeleteVar,
            },
            referenceType: VariableReferenceType.Delete,
            variableType: BrunoVariableType.Runtime,
            scope: VariableAvailabilityScopes.Collection,
        },
        [InbuiltFunctionName.GetRequestVar]: {
            identifier: {
                baseIdentifier: InbuiltFunctionBaseIdentifierEnum.Bru,
                functionName: InbuiltFunctionName.GetRequestVar,
            },
            referenceType: VariableReferenceType.Read,
            variableType: BrunoVariableType.Request,
        },
        [InbuiltFunctionName.GetFolderVar]: {
            identifier: {
                baseIdentifier: InbuiltFunctionBaseIdentifierEnum.Bru,
                functionName: InbuiltFunctionName.GetFolderVar,
            },
            referenceType: VariableReferenceType.Read,
            variableType: BrunoVariableType.Folder,
        },
        [InbuiltFunctionName.GetCollectionVar]: {
            identifier: {
                baseIdentifier: InbuiltFunctionBaseIdentifierEnum.Bru,
                functionName: InbuiltFunctionName.GetCollectionVar,
            },
            referenceType: VariableReferenceType.Read,
            variableType: BrunoVariableType.Collection,
        },
        [InbuiltFunctionName.HasCollectionVar]: {
            identifier: {
                baseIdentifier: InbuiltFunctionBaseIdentifierEnum.Bru,
                functionName: InbuiltFunctionName.HasCollectionVar,
            },
            referenceType: VariableReferenceType.Read,
            variableType: BrunoVariableType.Collection,
        },
        [InbuiltFunctionName.SetCollectionVar]: {
            identifier: {
                baseIdentifier: InbuiltFunctionBaseIdentifierEnum.Bru,
                functionName: InbuiltFunctionName.SetCollectionVar,
            },
            referenceType: VariableReferenceType.Write,
            variableType: BrunoVariableType.Collection,
            scope: VariableAvailabilityScopes.Collection,
        },
        [InbuiltFunctionName.DeleteCollectionVar]: {
            identifier: {
                baseIdentifier: InbuiltFunctionBaseIdentifierEnum.Bru,
                functionName: InbuiltFunctionName.DeleteCollectionVar,
            },
            referenceType: VariableReferenceType.Delete,
            variableType: BrunoVariableType.Collection,
            scope: VariableAvailabilityScopes.Collection,
        },
        [InbuiltFunctionName.GetProcessEnv]: {
            identifier: {
                baseIdentifier: InbuiltFunctionBaseIdentifierEnum.Bru,
                functionName: InbuiltFunctionName.GetProcessEnv,
            },
            referenceType: VariableReferenceType.Read,
            variableType: BrunoVariableType.ProcessEnv,
        },
        [InbuiltFunctionName.GetOauth2CredentialVar]: {
            identifier: {
                baseIdentifier: InbuiltFunctionBaseIdentifierEnum.Bru,
                functionName: InbuiltFunctionName.GetOauth2CredentialVar,
            },
            // The argument is the full variable name `$oauth2.<id>.<field>`.
            referenceType: VariableReferenceType.Read,
            variableType: BrunoVariableType.OAuth2Credential,
        },
        [InbuiltFunctionName.ResetOauth2Credential]: {
            identifier: {
                baseIdentifier: InbuiltFunctionBaseIdentifierEnum.Bru,
                functionName: InbuiltFunctionName.ResetOauth2Credential,
            },
            // The argument is the plain token ID.
            referenceType: VariableReferenceType.Delete,
            variableType: BrunoVariableType.OAuth2Credential,
        },
    };
}
