import type { ISpsComponentBase } from "@sps/ui-adapter";
export const variant = "admin-v2-form" as const;
export interface IComponentProps extends ISpsComponentBase {
  variant: typeof variant;
  data?: { id: string };
  walletHref?: (id: string) => string;
  transactionHref?: (id: string) => string;
}
export interface IComponentPropsExtended extends IComponentProps {}
