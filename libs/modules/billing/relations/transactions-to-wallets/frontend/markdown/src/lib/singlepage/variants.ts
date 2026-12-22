import { nonPublicMarkdownRelation } from "@sps/shared-frontend-api";
import { render as renderDefault } from "./default";
import { render as renderHidden } from "./hidden";
import { render as renderRecipient } from "./recipient";
import { render as renderSender } from "./sender";
import { render as renderProvider } from "./provider";
import { render as renderPayer } from "./payer";
import { render as renderAdvanceRecipient } from "./advance-recipient";

export const content = {
  ...nonPublicMarkdownRelation,
  renderers: {
    default: renderDefault,
    hidden: renderHidden,
    recipient: renderRecipient,
    sender: renderSender,
    provider: renderProvider,
    payer: renderPayer,
    "advance-recipient": renderAdvanceRecipient,
  },
};
