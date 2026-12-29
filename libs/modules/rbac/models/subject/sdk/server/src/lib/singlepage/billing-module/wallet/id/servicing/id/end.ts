import {
  type IWalletResults,
  endWalletServicingSchema,
} from "@sps/rbac/models/subject/sdk/model";
import { type IAccountRequest, request } from "../../../../../wallet-accounts";
export interface IProps extends IAccountRequest {
  billingModuleWalletId: string;
  billingModuleWalletAssignmentId: string;
}
export type IResult = IWalletResults["endAssignment"];
export function action(props: IProps): Promise<IResult> {
  const {
    walletId: _walletId,
    assignmentId: _assignmentId,
    ...fields
  } = endWalletServicingSchema.parse({
    walletId: props.billingModuleWalletId,
    assignmentId: props.billingModuleWalletAssignmentId,
  });
  return request<IResult>(
    props,
    "PATCH",
    `/billing-module/wallets/${encodeURIComponent(props.billingModuleWalletId)}/servicing/${encodeURIComponent(props.billingModuleWalletAssignmentId)}/end`,
    fields,
  );
}
