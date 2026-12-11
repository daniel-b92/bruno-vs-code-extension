import {
    BrunoVariableReference,
    Logger,
    OAuth2TokenConfig,
    VariableScopeSection,
} from "@global_shared";
import { LanguageFeatureBaseRequest, TypedCollection } from "..";

export interface VariableSectionRequest {
    request: LanguageFeatureBaseRequest;
    file: {
        collection: TypedCollection;
        allSections: VariableScopeSection[];
        /** The OAuth2 configs of the current content of the file (which can be newer than the content in the collection cache). */
        oAuth2TokenConfigs: OAuth2TokenConfig[];
        sectionContainingPosition: VariableScopeSection;
    };
    logger?: Logger;
}

export interface MatchingDynamicVariables {
    fromSameFile: {
        blockName: string;
        variableReference: BrunoVariableReference;
    }[];
    fromOtherFiles: EquivalentVariableReferencesFromOtherFiles[];
}

export interface EquivalentVariableReferencesFromOtherFiles<
    T extends VariableReferenceFromOtherFile = VariableReferenceFromOtherFile,
> {
    mostRelevantReference: T;
    otherMatchingReferences: T[];
}

export interface StaticScriptVariableReference extends VariableReferenceFromOtherFile {
    /** The name of the section in which the reference is defined (e.g. the Bru block name or the Yaml key path). */
    sectionName: string;
    /** The relative path of the file that contains the definition. For folders and the collection, that is their settings file instead of their directory. */
    definingFile: string;
}

export interface VariableReferenceFromOtherFile {
    path: {
        absolute: string;
        relativeToSourceFile: string;
    };
    indirectionLevel: number;
    reference: BrunoVariableReference;
}
