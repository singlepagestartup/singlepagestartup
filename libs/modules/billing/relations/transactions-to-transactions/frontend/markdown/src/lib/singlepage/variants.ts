import { nonPublicMarkdownRelation } from "@sps/shared-frontend-api";
import { render as renderDefault } from "./default";
import { render as renderHidden } from "./hidden";
import { render as renderSettlement } from "./settlement";
import { render as renderCharge } from "./charge";
import { render as renderChargeMovement } from "./charge-movement";
import { render as renderMovement } from "./movement";
import { render as renderRefund } from "./refund";
import { render as renderAllocation } from "./allocation";
import { render as renderRequestHold } from "./request-hold";

export const content = {
  ...nonPublicMarkdownRelation,
  renderers: {
    default: renderDefault,
    hidden: renderHidden,
    settlement: renderSettlement,
    charge: renderCharge,
    "charge-movement": renderChargeMovement,
    movement: renderMovement,
    refund: renderRefund,
    allocation: renderAllocation,
    "request-hold": renderRequestHold,
  },
};
