import { nonPublicMarkdownRelation } from "@sps/shared-frontend-api";
import { render as renderDefault } from "./default";
import { render as renderHidden } from "./hidden";
import { render as renderBankBaseCurrency } from "./bank-base-currency";
import { render as renderBankQuoteCurrency } from "./bank-quote-currency";

export const content = {
  ...nonPublicMarkdownRelation,
  renderers: {
    default: renderDefault,
    hidden: renderHidden,
    "bank-base-currency": renderBankBaseCurrency,
    "bank-quote-currency": renderBankQuoteCurrency,
  },
};
