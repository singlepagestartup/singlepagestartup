import { nonPublicMarkdownModel } from "@sps/shared-frontend-api";
import { render as renderDefault } from "./default";
import { render as renderHidden } from "./hidden";
import { render as renderPurchaseAiChat } from "./purchase-ai-chat";
import { render as renderBankQuote } from "./bank-quote";
import { render as renderCurrencyExchange } from "./currency-exchange";

export const content = {
  ...nonPublicMarkdownModel,
  renderers: {
    default: renderDefault,
    hidden: renderHidden,
    "purchase-ai-chat": renderPurchaseAiChat,
    "bank-quote": renderBankQuote,
    "currency-exchange": renderCurrencyExchange,
  },
};
