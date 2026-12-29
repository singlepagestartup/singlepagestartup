import type { z } from "zod";
import {
  type IWalletResults,
  publishOfferPriceSchema,
} from "@sps/rbac/models/subject/sdk/model";
import {
  type IAccountRequest,
  request,
} from "../../../../../../wallet-accounts";
export interface IProps extends IAccountRequest {
  ecommerceModuleStoreId: string;
  ecommerceModuleOfferId: string;
  data: Omit<z.input<typeof publishOfferPriceSchema>, "storeId" | "offerId">;
}
export type IResult = IWalletResults["publish"];
export function action(props: IProps): Promise<IResult> {
  const {
    storeId: _storeId,
    offerId: _offerId,
    ...fields
  } = publishOfferPriceSchema.parse({
    ...props.data,
    storeId: props.ecommerceModuleStoreId,
    offerId: props.ecommerceModuleOfferId,
  });
  return request<IResult>(
    props,
    "POST",
    `/ecommerce-module/stores/${encodeURIComponent(props.ecommerceModuleStoreId)}/offers/${encodeURIComponent(props.ecommerceModuleOfferId)}/prices`,
    fields,
  );
}
