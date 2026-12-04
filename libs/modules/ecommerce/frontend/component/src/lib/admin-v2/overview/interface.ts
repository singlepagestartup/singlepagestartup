import { ISpsComponentBase } from "@sps/ui-adapter";

export interface IComponentProps extends ISpsComponentBase {
  url: string;
  billingModuleWalletHref?: (id: string) => string;
  storeWalletAssignmentsHref?: (storeSlug: string) => string;
}

export interface IComponentPropsExtended extends IComponentProps {}
