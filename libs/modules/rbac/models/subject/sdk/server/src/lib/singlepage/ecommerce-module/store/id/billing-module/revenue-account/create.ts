import type { z } from "zod";
import {
  type IWalletResults,
  createStoreRevenueAccountSchema,
} from "@sps/rbac/models/subject/sdk/model";
import { type IAccountRequest, request } from "../../../../../wallet-accounts";
export interface IProps extends IAccountRequest {
  ecommerceModuleStoreId: string;
  data: Omit<z.input<typeof createStoreRevenueAccountSchema>, "storeId">;
}
export type IResult = IWalletResults["createStoreRevenueAccount"];
export function action(props: IProps): Promise<IResult> {
  const { storeId: _storeId, ...fields } =
    createStoreRevenueAccountSchema.parse({
      ...props.data,
      storeId: props.ecommerceModuleStoreId,
    });
  return request<IResult>(
    props,
    "POST",
    `/ecommerce-module/stores/${encodeURIComponent(props.ecommerceModuleStoreId)}/billing-module/revenue-accounts`,
    fields,
  );
}
