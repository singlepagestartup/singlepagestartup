import type { z } from "zod";
import {
  ecommerceModuleStoreFindByIdOfferFindByIdPriceHistoryPath,
  type IWalletResults,
  offerPriceHistorySchema,
} from "@sps/rbac/models/subject/sdk/model";
import { type IAccountRequest, request } from "../../../../../wallet-accounts";
export interface IProps extends IAccountRequest {
  ecommerceModuleStoreId: string;
  ecommerceModuleOfferId: string;
  params?: Omit<z.input<typeof offerPriceHistorySchema>, "storeId" | "offerId">;
}
export type IResult = IWalletResults["priceHistory"];
export function action(props: IProps): Promise<IResult> {
  const {
    storeId: _storeId,
    offerId: _offerId,
    ...fields
  } = offerPriceHistorySchema.parse({
    ...props.params,
    storeId: props.ecommerceModuleStoreId,
    offerId: props.ecommerceModuleOfferId,
  });
  return request<IResult>(
    props,
    "GET",
    ecommerceModuleStoreFindByIdOfferFindByIdPriceHistoryPath(props),
    fields,
  );
}
