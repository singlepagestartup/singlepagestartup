import { nonPublicMarkdownRelation } from "@sps/shared-frontend-api";
import { render as renderDefault } from "./default";
import { render as renderHidden } from "./hidden";
import { render as renderCustomerPayment } from "./customer-payment";
import { render as renderPayout } from "./payout";
import { render as renderReservation } from "./reservation";

export const content = {
  ...nonPublicMarkdownRelation,
  renderers: {
    default: renderDefault,
    hidden: renderHidden,
    "customer-payment": renderCustomerPayment,
    payout: renderPayout,
    reservation: renderReservation,
  },
};
