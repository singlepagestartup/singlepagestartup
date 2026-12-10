"use client";

import { factory, queryClient } from "@sps/shared-frontend-client-api";
import { NEXT_PUBLIC_API_SERVICE_URL } from "@sps/shared-utils";
import {
  route,
  type IModel,
} from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents-to-stores-to-products-to-attributes/sdk/model";

export const { find: useAdminRecords } = factory<IModel>({
  host: NEXT_PUBLIC_API_SERVICE_URL,
  route: route + "/admin-records",
  queryClient,
});
