import { nonPublicMarkdownRelation } from "@sps/shared-frontend-api";
import { render as renderDefault } from "./default";
import { render as renderHidden } from "./hidden";
import { render as renderAllocation } from "./allocation";
import { render as renderWalletDeposit } from "./wallet-deposit";

export const content = {
  ...nonPublicMarkdownRelation,
  renderers: {
    default: renderDefault,
    hidden: renderHidden,
    allocation: renderAllocation,
    "wallet-deposit": renderWalletDeposit,
  },
};
