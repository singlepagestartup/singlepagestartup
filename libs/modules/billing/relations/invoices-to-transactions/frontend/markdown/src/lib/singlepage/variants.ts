import { nonPublicMarkdownRelation } from "@sps/shared-frontend-api";
import { render as renderDefault } from "./default";
import { render as renderHidden } from "./hidden";
import { render as renderPayment } from "./payment";
import { render as renderWalletDeposit } from "./wallet-deposit";
import { render as renderProviderPayment } from "./provider-payment";

export const content = {
  ...nonPublicMarkdownRelation,
  renderers: {
    default: renderDefault,
    hidden: renderHidden,
    payment: renderPayment,
    "wallet-deposit": renderWalletDeposit,
    "provider-payment": renderProviderPayment,
  },
};
