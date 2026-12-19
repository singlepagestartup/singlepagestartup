export { type IModel } from "@sps/rbac/models/subject/sdk/model";
import type { ISpsComponentBase } from "@sps/ui-adapter";
import type { UseConnectionReturnType } from "wagmi";

export const variant =
  "authentication-ethereum-virtual-machine-default" as const;

export interface IComponentProps extends ISpsComponentBase {
  variant: typeof variant;
  className?: string;
}

export interface IComponentPropsExtended extends IComponentProps {}

export interface IAuthenticationFormProps extends IComponentPropsExtended {
  account: UseConnectionReturnType;
}
