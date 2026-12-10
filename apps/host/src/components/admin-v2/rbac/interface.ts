export interface IComponentProps {
  language: string;
  isServer: boolean;
  url: string;
  showExecutions: boolean;
  executionId?: string;
  executionListHref: string;
  executionHref: (id: string) => string;
  billingModuleTransactionHref: (id: string) => string;
}
