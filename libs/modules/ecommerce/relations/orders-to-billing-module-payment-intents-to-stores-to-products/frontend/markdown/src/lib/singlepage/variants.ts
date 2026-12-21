import { nonPublicMarkdownRelation } from "@sps/shared-frontend-api";
import { render as renderDefault } from "./default";
import { render as renderHidden } from "./hidden";
import { render as renderAccepted } from "./accepted";
import { render as renderWalletProvider } from "./wallet-provider";
import { render as renderWalletOffer } from "./wallet-offer";

export const content = {
  ...nonPublicMarkdownRelation,
  renderers: {
    default: renderDefault,
    hidden: renderHidden,
    accepted: renderAccepted,
    "wallet-provider": renderWalletProvider,
    "wallet-offer": renderWalletOffer,
  },
};
