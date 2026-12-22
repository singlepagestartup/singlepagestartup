import { nonPublicMarkdownModel } from "@sps/shared-frontend-api";
import { render as renderDefault } from "./default";
import { render as renderHidden } from "./hidden";
import { render as renderPurchaseDefault } from "./purchase-default";
import { render as renderBankQuote } from "./bank-quote";
import { render as renderCurrencyExchange } from "./currency-exchange";

export const content = {
  ...nonPublicMarkdownModel,
  renderers: {
    default: renderDefault,
    hidden: renderHidden,
    "purchase-default": renderPurchaseDefault,
    "bank-quote": renderBankQuote,
    "currency-exchange": renderCurrencyExchange,
  },
};
