export interface IComponentProps {
  language: string;
  isServer: boolean;
  url: string;
  billingModuleWalletHref?: (id: string) => string;
  storeWalletAssignmentsHref?: (storeSlug: string) => string;
}
