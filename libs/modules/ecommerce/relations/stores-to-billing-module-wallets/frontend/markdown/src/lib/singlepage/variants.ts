import { nonPublicMarkdownRelation } from "@sps/shared-frontend-api";
import { render as renderDefault } from "./default";
import { render as renderHidden } from "./hidden";
import { render as renderBankSettlement } from "./bank-settlement";
import { render as renderRevenue } from "./revenue";
import { render as renderServicing } from "./servicing";
import { render as renderWorkFunding } from "./work-funding";
import { render as renderCommission } from "./commission";
import { render as renderExchange } from "./exchange";

export const content = {
  ...nonPublicMarkdownRelation,
  renderers: {
    default: renderDefault,
    hidden: renderHidden,
    "bank-settlement": renderBankSettlement,
    revenue: renderRevenue,
    servicing: renderServicing,
    "work-funding": renderWorkFunding,
    commission: renderCommission,
    exchange: renderExchange,
  },
};
