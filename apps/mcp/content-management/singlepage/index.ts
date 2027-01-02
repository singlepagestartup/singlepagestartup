import { sdkMethodsTool } from "./sdk/sdk-methods";
import { sdkCallTool } from "./sdk/sdk-call";
import { MCP_SERVER_INSTRUCTIONS } from "../../lib/guidance";
import {
  projectGuideResource,
  projectGuideTool,
} from "./guidance/project-guide";
import {
  contentOperationsGuideResource,
  contentOperationsGuideTool,
} from "./guidance/content-operations-guide";
import { moduleListResource, moduleListTool } from "./discovery/module-list";
import { ecommerceOfferCreateTool } from "./ecommerce/ecommerce-offer-create";
import { ecommerceCatalogueAttributeSetTool } from "./ecommerce/ecommerce-catalogue-attribute-set";
import { modelSchemaTool } from "./discovery/model-schema";
import { relationSchemaTool } from "./discovery/relation-schema";
import { modelRecordCountTool } from "./models/model-record-count";
import { modelRecordFindTool } from "./models/model-record-find";
import { modelRecordGetTool } from "./models/model-record-get";
import { modelRecordCreateTool } from "./models/model-record-create";
import { modelRecordUpdateTool } from "./models/model-record-update";
import { modelRecordDeletePreviewTool } from "./models/model-record-delete-preview";
import { modelRecordDeleteApplyTool } from "./models/model-record-delete-apply";
import { modelRecordRestoreTool } from "./models/model-record-restore";
import { modelRecordDestroyPreviewTool } from "./models/model-record-destroy-preview";
import { modelRecordDestroyApplyTool } from "./models/model-record-destroy-apply";
import { relationRecordCountTool } from "./relations/relation-record-count";
import { relationRecordFindTool } from "./relations/relation-record-find";
import { relationRecordGetTool } from "./relations/relation-record-get";
import { relationRecordCreateTool } from "./relations/relation-record-create";
import { relationRecordUpdateTool } from "./relations/relation-record-update";
import { relationRecordDeletePreviewTool } from "./relations/relation-record-delete-preview";
import { relationRecordDeleteApplyTool } from "./relations/relation-record-delete-apply";
import { relationRecordRestoreTool } from "./relations/relation-record-restore";
import { relationRecordDestroyPreviewTool } from "./relations/relation-record-destroy-preview";
import { relationRecordDestroyApplyTool } from "./relations/relation-record-destroy-apply";
import { pagePreviewTool } from "./host/page-preview";
import { solveSinglePageStartupTaskPrompt } from "./guidance/solve-singlepagestartup-task";

export const singlepage = {
  definitions: [
    projectGuideResource,
    contentOperationsGuideResource,
    moduleListResource,
    ecommerceOfferCreateTool,
    ecommerceCatalogueAttributeSetTool,
    projectGuideTool,
    contentOperationsGuideTool,
    moduleListTool,
    sdkMethodsTool,
    sdkCallTool,
    modelSchemaTool,
    relationSchemaTool,
    modelRecordCountTool,
    modelRecordFindTool,
    modelRecordGetTool,
    modelRecordCreateTool,
    modelRecordUpdateTool,
    modelRecordDeletePreviewTool,
    modelRecordDeleteApplyTool,
    modelRecordRestoreTool,
    modelRecordDestroyPreviewTool,
    modelRecordDestroyApplyTool,
    relationRecordCountTool,
    relationRecordFindTool,
    relationRecordGetTool,
    relationRecordCreateTool,
    relationRecordUpdateTool,
    relationRecordDeletePreviewTool,
    relationRecordDeleteApplyTool,
    relationRecordRestoreTool,
    relationRecordDestroyPreviewTool,
    relationRecordDestroyApplyTool,
    pagePreviewTool,
    solveSinglePageStartupTaskPrompt,
  ],
  instructions: MCP_SERVER_INSTRUCTIONS,
};
