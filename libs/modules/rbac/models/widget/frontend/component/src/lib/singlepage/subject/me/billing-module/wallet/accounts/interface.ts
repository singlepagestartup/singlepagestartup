import type {
  IComponentPropsExtended as IParentExtended,
  IComponentProps as IParent,
} from "@sps/shared-frontend-components/singlepage/default/interface";
import type { IModel } from "@sps/rbac/models/widget/sdk/model";

export const variant = "subject-me-wallet-accounts" as const;
export interface IComponentProps extends IParent<IModel, typeof variant> {}
export interface IComponentPropsExtended extends IParentExtended<
  IModel,
  typeof variant,
  IComponentProps
> {}

export interface IWalletFundingRequest {
  storeId: string;
  recipientWalletId: string;
  currencyId: string;
}
