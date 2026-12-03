import { ISpsComponentBase } from "@sps/ui-adapter";

export const variant = "default" as const;

export interface IComponentProps extends ISpsComponentBase {
  variant: typeof variant;
  transactionHref?: (id: string) => string;
  walletHref?: (id: string) => string;
}
