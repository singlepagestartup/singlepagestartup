import { nonPublicMarkdownRelation } from "@sps/shared-frontend-api";
import { render as renderDefault } from "./default";
import { render as renderHidden } from "./hidden";
import { render as renderAccepted } from "./accepted";
import { render as renderWalletLine } from "./wallet-line";

export const content = {
  ...nonPublicMarkdownRelation,
  renderers: {
    default: renderDefault,
    hidden: renderHidden,
    accepted: renderAccepted,
    "wallet-line": renderWalletLine,
  },
};
