import type { IModel } from "./index";

export {
  offerSettingsSchema,
  offerSettingsInputSchema,
} from "@sps/ecommerce/relations/stores-to-products/backend/repository/database/src/lib/settings";

export function offerUsesOrderDiscussion(
  settings?: IModel["settings"],
  workMetered = false,
) {
  return Boolean(
    settings?.workPaymentMode ||
    settings?.requiresResultAcceptance ||
    workMetered,
  );
}
