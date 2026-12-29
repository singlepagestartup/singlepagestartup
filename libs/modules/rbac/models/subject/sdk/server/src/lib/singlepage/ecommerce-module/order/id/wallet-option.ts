import type { z } from "zod";
import {
  ecommerceModuleOrderFindByIdWalletOptionsPath,
  type IWalletResults,
  checkoutWalletOptionsSchema,
} from "@sps/rbac/models/subject/sdk/model";
import { type IAccountRequest, request } from "../../../wallet-accounts";
export interface IProps extends IAccountRequest {
  ecommerceModuleOrderId: string;
  params: Omit<z.input<typeof checkoutWalletOptionsSchema>, "orderId">;
}
export type IResult = IWalletResults["checkoutOptions"];
export function action(props: IProps): Promise<IResult> {
  const { orderId: _orderId, ...fields } = checkoutWalletOptionsSchema.parse({
    ...props.params,
    orderId: props.ecommerceModuleOrderId,
  });
  return request<IResult>(
    props,
    "GET",
    ecommerceModuleOrderFindByIdWalletOptionsPath(props),
    fields,
  );
}
