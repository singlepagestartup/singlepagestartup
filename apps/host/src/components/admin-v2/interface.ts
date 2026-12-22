export interface IComponentProps {
  isServer: boolean;
  className?: string;
  language: string;
  url: string;
}

export interface IComponentPropsExtended extends IComponentProps {
  billingHref: string;
  executionListHref: string;
  walletHref: (id: string) => string;
  transactionHref: (id: string) => string;
  executionHref: (id: string) => string;
  storeWalletAssignmentsHref: (slug: string) => string;
}

export interface IClientComponentProps extends Omit<
  IComponentProps,
  "isServer"
> {}
