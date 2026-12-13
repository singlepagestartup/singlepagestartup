import { nonPublicMarkdownRelation } from "@sps/shared-frontend-api";
import { render as renderDefault } from "./default";
import { render as renderHidden } from "./hidden";
import { render as renderOwner } from "./owner";
import { render as renderCrmManager } from "./crm-manager";
import { render as renderCrmManagerFinance } from "./crm-manager-finance";
import { render as renderCrmWorker } from "./crm-worker";
import { render as renderCrmAgent } from "./crm-agent";

export const content = {
  ...nonPublicMarkdownRelation,
  renderers: {
    default: renderDefault,
    hidden: renderHidden,
    owner: renderOwner,
    "crm-manager": renderCrmManager,
    "crm-manager-finance": renderCrmManagerFinance,
    "crm-worker": renderCrmWorker,
    "crm-agent": renderCrmAgent,
  },
};
