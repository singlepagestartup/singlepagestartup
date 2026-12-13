import type { IContentModel } from "@sps/shared-frontend-api";
import { api } from "@sps/website-builder/models/feature/sdk/server";
import { policy as policyCard, render as renderCard } from "./card";
import {
  policy as policyContextHeading,
  render as renderContextHeading,
} from "./context-heading";
import {
  policy as policyContextNote,
  render as renderContextNote,
} from "./context-note";
import {
  policy as policyContextProjectHeading,
  render as renderContextProjectHeading,
} from "./context-project-heading";
import {
  policy as policyContextResult,
  render as renderContextResult,
} from "./context-result";
import {
  policy as policyCopyRequest,
  render as renderCopyRequest,
} from "./copy-request";
import { policy as policyDefault, render as renderDefault } from "./default";
import {
  policy as policyDefinitionCard,
  render as renderDefinitionCard,
} from "./definition-card";
import {
  policy as policyDefinitionChecklist,
  render as renderDefinitionChecklist,
} from "./definition-checklist";
import {
  policy as policyDefinitionItem,
  render as renderDefinitionItem,
} from "./definition-item";
import {
  policy as policyDemoDocument,
  render as renderDemoDocument,
} from "./demo-document";
import {
  policy as policyDemoHandoff,
  render as renderDemoHandoff,
} from "./demo-handoff";
import {
  policy as policyDemoProject,
  render as renderDemoProject,
} from "./demo-project";
import { policy as policyDocument, render as renderDocument } from "./document";
import { policy as policyDropdown, render as renderDropdown } from "./dropdown";
import {
  policy as policyLandingDisclosure,
  render as renderLandingDisclosure,
} from "./landing-disclosure";
import {
  policy as policyLandingFollowup,
  render as renderLandingFollowup,
} from "./landing-followup";
import {
  policy as policyLandingIntroduction,
  render as renderLandingIntroduction,
} from "./landing-introduction";
import {
  policy as policyLandingWorkflow,
  render as renderLandingWorkflow,
} from "./landing-workflow";
import {
  policy as policyPreviewScroll,
  render as renderPreviewScroll,
} from "./preview-scroll";
import {
  policy as policySelectable,
  render as renderSelectable,
} from "./selectable";
import { policy as policyStep, render as renderStep } from "./step";
import { render as renderHidden } from "./hidden";

export const content = {
  api,
  variants: {
    card: policyCard,
    "context-heading": policyContextHeading,
    "context-note": policyContextNote,
    "context-project-heading": policyContextProjectHeading,
    "context-result": policyContextResult,
    "copy-request": policyCopyRequest,
    default: policyDefault,
    "definition-card": policyDefinitionCard,
    "definition-checklist": policyDefinitionChecklist,
    "definition-item": policyDefinitionItem,
    "demo-document": policyDemoDocument,
    "demo-handoff": policyDemoHandoff,
    "demo-project": policyDemoProject,
    document: policyDocument,
    dropdown: policyDropdown,
    "landing-disclosure": policyLandingDisclosure,
    "landing-followup": policyLandingFollowup,
    "landing-introduction": policyLandingIntroduction,
    "landing-workflow": policyLandingWorkflow,
    "preview-scroll": policyPreviewScroll,
    selectable: policySelectable,
    step: policyStep,
  },
  renderers: {
    card: renderCard,
    "context-heading": renderContextHeading,
    "context-note": renderContextNote,
    "context-project-heading": renderContextProjectHeading,
    "context-result": renderContextResult,
    "copy-request": renderCopyRequest,
    default: renderDefault,
    "definition-card": renderDefinitionCard,
    "definition-checklist": renderDefinitionChecklist,
    "definition-item": renderDefinitionItem,
    "demo-document": renderDemoDocument,
    "demo-handoff": renderDemoHandoff,
    "demo-project": renderDemoProject,
    document: renderDocument,
    dropdown: renderDropdown,
    "landing-disclosure": renderLandingDisclosure,
    "landing-followup": renderLandingFollowup,
    "landing-introduction": renderLandingIntroduction,
    "landing-workflow": renderLandingWorkflow,
    "preview-scroll": renderPreviewScroll,
    selectable: renderSelectable,
    step: renderStep,
    hidden: renderHidden,
  },
} satisfies IContentModel;
