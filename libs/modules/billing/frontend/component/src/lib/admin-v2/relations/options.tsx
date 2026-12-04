import type { IAdminRelationOptions } from "@sps/shared-frontend-components/singlepage/admin-v2/table/relations";

const checkoutHistory = { editable: false, replaceConfigured: true } as const;

export const relationOptions: Readonly<
  Record<string, IAdminRelationOptions | undefined>
> = {
  "payment-intents-to-currencies": checkoutHistory,
  "payment-intents-to-invoices": checkoutHistory,
};
