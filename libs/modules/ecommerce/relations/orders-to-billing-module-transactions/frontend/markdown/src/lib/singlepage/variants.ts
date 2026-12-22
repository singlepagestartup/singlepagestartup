import { nonPublicMarkdownRelation } from "@sps/shared-frontend-api";
import { render as renderDefault } from "./default";
import { render as renderHidden } from "./hidden";
import { render as renderBankQuoteConfirmation } from "./bank-quote-confirmation";
import { render as renderPayout } from "./payout";
import { render as renderPurchase } from "./purchase";
import { render as renderRefund } from "./refund";
import { render as renderWorkExpense } from "./work-expense";
import { render as renderWorkFunding } from "./work-funding";

export const content = {
  ...nonPublicMarkdownRelation,
  renderers: {
    default: renderDefault,
    hidden: renderHidden,
    "bank-quote-confirmation": renderBankQuoteConfirmation,
    payout: renderPayout,
    purchase: renderPurchase,
    refund: renderRefund,
    "work-expense": renderWorkExpense,
    "work-funding": renderWorkFunding,
  },
};
