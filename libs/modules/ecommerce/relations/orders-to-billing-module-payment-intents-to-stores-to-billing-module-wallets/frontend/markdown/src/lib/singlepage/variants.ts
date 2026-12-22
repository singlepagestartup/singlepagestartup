import { nonPublicMarkdownRelation } from "@sps/shared-frontend-api";
import { render as renderDefault } from "./default";
import { render as renderHidden } from "./hidden";
import { render as renderRevenue } from "./revenue";
import { render as renderPayerServicing } from "./payer-servicing";
import { render as renderRecipientServicing } from "./recipient-servicing";

export const content = {
  ...nonPublicMarkdownRelation,
  renderers: {
    default: renderDefault,
    hidden: renderHidden,
    revenue: renderRevenue,
    "payer-servicing": renderPayerServicing,
    "recipient-servicing": renderRecipientServicing,
  },
};
