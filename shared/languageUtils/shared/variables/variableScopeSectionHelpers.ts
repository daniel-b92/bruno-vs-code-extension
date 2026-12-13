import {
    BlockRuntimeExecutionGroup,
    BrunoFileType,
    BrunoVariableType,
    ItemType,
    VariableAvailabilityScopes,
    VariableScopeSection,
    VariableScopeSectionKind,
} from "../../..";

export function getSectionRuntimeExecutionGroup(
    kind: VariableScopeSectionKind,
) {
    if (preRequestKinds().includes(kind)) {
        return BlockRuntimeExecutionGroup.PreRequest;
    }
    if (postResponseKinds().includes(kind)) {
        return BlockRuntimeExecutionGroup.PostResponse;
    }

    switch (kind) {
        case VariableScopeSectionKind.PostResponseVars:
            return BlockRuntimeExecutionGroup.PostResponseVars;
        case VariableScopeSectionKind.Assertions:
            return BlockRuntimeExecutionGroup.Assertions;
        case VariableScopeSectionKind.Tests:
            return BlockRuntimeExecutionGroup.Tests;
        default:
            return BlockRuntimeExecutionGroup.Request;
    }
}

export function getSectionsWithEarlierExecutionGroups<
    T extends Pick<VariableScopeSection, "kind">,
>(referenceKind: VariableScopeSectionKind, allSections: T[]) {
    const referenceGroup = getSectionRuntimeExecutionGroup(referenceKind);

    return allSections.filter(
        ({ kind }) => getSectionRuntimeExecutionGroup(kind) < referenceGroup,
    );
}

export function isCodeSection(kind: VariableScopeSectionKind) {
    return codeKinds().includes(kind);
}

export function hasVariableSupport(kind: VariableScopeSectionKind) {
    return kind != VariableScopeSectionKind.NoVariableSupport;
}

/**
 * Sections whose keys set variables.
 * The values of pre-request vars can also read variables by name (e.g. `{{baseUrl}}`), while the values of post-response vars are expressions.
 */
export function isScriptVarsSection(
    kind: VariableScopeSectionKind,
): kind is
    | VariableScopeSectionKind.PreRequestVars
    | VariableScopeSectionKind.PostResponseVars {
    return (
        kind == VariableScopeSectionKind.PreRequestVars ||
        kind == VariableScopeSectionKind.PostResponseVars
    );
}

/**
 * The scripts, in which the variables that are set in a `PreRequestVars` section can be read (via `bru.getRequestVar` / `bru.getFolderVar` / `bru.getCollectionVar`).
 * Bruno passes the request, folder and collection variables to all script runtimes (pre-request scripts, post-response scripts, tests and the gRPC scripts).
 */
export function getScriptSectionsForPreRequestVars() {
    return codeKinds();
}

/**
 * Pre-request variables are only available as request, folder or collection variables (depending on the item type).
 * Post-response variables (and `set-variable` actions) are runtime variables, like variables set via `bru.setVar`.
 */
export function getVariableTypeAndScopeForScriptVars(
    kind:
        | VariableScopeSectionKind.PreRequestVars
        | VariableScopeSectionKind.PostResponseVars,
    itemType: ItemType,
):
    | {
          variableType: BrunoVariableType.Runtime;
          scope?: undefined;
      }
    | {
          variableType:
              | BrunoVariableType.Request
              | BrunoVariableType.Folder
              | BrunoVariableType.Collection;
          scope: typeof VariableAvailabilityScopes.PreRequestScriptForOwnItemAndDescendants;
      } {
    return kind == VariableScopeSectionKind.PostResponseVars
        ? { variableType: BrunoVariableType.Runtime }
        : {
              variableType:
                  itemType == BrunoFileType.RequestFile
                      ? BrunoVariableType.Request
                      : itemType == BrunoFileType.CollectionSettingsFile
                        ? BrunoVariableType.Collection
                        : BrunoVariableType.Folder,
              scope: VariableAvailabilityScopes.PreRequestScriptForOwnItemAndDescendants,
          };
}

function preRequestKinds() {
    return [
        VariableScopeSectionKind.PreRequestScript,
        VariableScopeSectionKind.PreRequestVars,
        VariableScopeSectionKind.GrpcBeforeCallStartScript,
        VariableScopeSectionKind.GrpcBeforeMessageSendScript,
    ];
}

function postResponseKinds() {
    return [
        VariableScopeSectionKind.PostResponseScript,
        VariableScopeSectionKind.GrpcAfterMessageReceiveScript,
        VariableScopeSectionKind.GrpcAfterCallEndScript,
    ];
}

function codeKinds() {
    return [
        VariableScopeSectionKind.PreRequestScript,
        VariableScopeSectionKind.PostResponseScript,
        VariableScopeSectionKind.Tests,
        VariableScopeSectionKind.GrpcBeforeCallStartScript,
        VariableScopeSectionKind.GrpcBeforeMessageSendScript,
        VariableScopeSectionKind.GrpcAfterMessageReceiveScript,
        VariableScopeSectionKind.GrpcAfterCallEndScript,
    ];
}
