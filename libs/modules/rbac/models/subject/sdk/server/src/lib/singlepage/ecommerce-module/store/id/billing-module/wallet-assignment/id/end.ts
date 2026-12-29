import type { z } from "zod";
import {
  type IWalletResults,
  endStoreWalletAssignmentSchema,
} from "@sps/rbac/models/subject/sdk/model";
import {
  type IAccountRequest,
  request,
} from "../../../../../../wallet-accounts";
export interface IProps extends IAccountRequest {
  ecommerceModuleStoreId: string;
  billingModuleWalletAssignmentId: string;
  data: Omit<
    z.input<typeof endStoreWalletAssignmentSchema>,
    "storeId" | "assignmentId"
  >;
}
export type IResult = IWalletResults["endAssignment"];
export function action(props: IProps): Promise<IResult> {
  const {
    storeId: _storeId,
    assignmentId: _assignmentId,
    ...fields
  } = endStoreWalletAssignmentSchema.parse({
    ...props.data,
    storeId: props.ecommerceModuleStoreId,
    assignmentId: props.billingModuleWalletAssignmentId,
  });
  return request<IResult>(
    props,
    "PATCH",
    `/ecommerce-module/stores/${encodeURIComponent(props.ecommerceModuleStoreId)}/billing-module/wallet-assignments/${encodeURIComponent(props.billingModuleWalletAssignmentId)}/end`,
    fields,
  );
}
