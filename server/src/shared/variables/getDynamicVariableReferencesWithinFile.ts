import {
    BrunoVariableType,
    getSectionRuntimeExecutionGroup,
    getSectionsWithEarlierExecutionGroups,
    VariableReferenceType,
    VariableScopeSectionKind,
} from "@global_shared";
import { VariableSectionRequest } from "./interfaces";
import { filterDynamicReferences } from "./filterDynamicReferences";

export function getDynamicVariableReferencesWithinFile(
    {
        request: { token },
        file: { allSections, sectionContainingPosition },
        logger,
    }: VariableSectionRequest,
    referenceTypeInSourceFile: VariableReferenceType,
    variableTypeInSourceFile: BrunoVariableType,
) {
    // Bruno resolves the values of pre-request vars together with the request, so after the pre-request scripts.
    const sourceSectionKind =
        sectionContainingPosition.kind ==
            VariableScopeSectionKind.PreRequestVars &&
        referenceTypeInSourceFile == VariableReferenceType.Read
            ? VariableScopeSectionKind.Request
            : sectionContainingPosition.kind;
    const otherRelevantSections =
        referenceTypeInSourceFile != VariableReferenceType.Write
            ? getSectionsWithEarlierExecutionGroups(
                  sourceSectionKind,
                  allSections,
              )
            : // The values of pre-request vars are resolved together with the request (see above).
              allSections.filter(
                  ({ kind }) =>
                      getSectionRuntimeExecutionGroup(
                          kind == VariableScopeSectionKind.PreRequestVars
                              ? VariableScopeSectionKind.Request
                              : kind,
                      ) > getSectionRuntimeExecutionGroup(sourceSectionKind),
              );

    if (otherRelevantSections.length == 0) {
        return [];
    }

    if (token.isCancellationRequested) {
        logger?.debug("Cancellation requested for language feature.");
        return [];
    }

    return otherRelevantSections
        .flatMap(({ name: blockName, variableReferences: refs }) =>
            refs && refs.length > 0
                ? filterDynamicReferences(
                      refs,
                      referenceTypeInSourceFile,
                      variableTypeInSourceFile,
                  ).map((ref) => ({
                      blockName,
                      variableReference: ref,
                  }))
                : undefined,
        )
        .filter((v) => v != undefined);
}
