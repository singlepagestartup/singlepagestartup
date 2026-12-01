import type { ReactNode } from "react";
import type { IModel } from "@sps/website-builder/models/widget/sdk/model";
import type {
  IComponentProps as IParent,
  IComponentPropsExtended as IParentExtended,
} from "@sps/shared-frontend-components/singlepage/default/interface";
export interface IWalletPresentationSlots {
  walletAccounts?: {
    selector: ReactNode;
    balance: ReactNode;
    currencies: ReactNode;
    history: ReactNode;
    offers: ReactNode;
    operation?: ReactNode;
  };
}

export const variant = "content-wallet-accounts" as const;
export interface IComponentProps extends IParent<IModel, typeof variant> {
  language: string;
  children?: ReactNode;
  slots?: IWalletPresentationSlots;
}
export interface IComponentPropsExtended extends IParentExtended<
  IModel,
  typeof variant,
  IComponentProps
> {}
