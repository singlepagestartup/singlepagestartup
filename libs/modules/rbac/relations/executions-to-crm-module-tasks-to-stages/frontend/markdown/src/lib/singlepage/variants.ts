import { nonPublicMarkdownRelation } from "@sps/shared-frontend-api";
import { render as renderDefault } from "./default";
import { render as renderHidden } from "./hidden";
import { render as renderStage } from "./stage";
import { render as renderCartProposal } from "./cart-proposal";
import { render as renderEvent } from "./event";
import { render as renderOriginStage } from "./origin-stage";

export const content = {
  ...nonPublicMarkdownRelation,
  renderers: {
    default: renderDefault,
    hidden: renderHidden,
    stage: renderStage,
    "cart-proposal": renderCartProposal,
    event: renderEvent,
    "origin-stage": renderOriginStage,
  },
};
