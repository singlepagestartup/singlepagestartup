import { ISpsComponentBase } from "@sps/ui-adapter";

export interface IComponentProps extends ISpsComponentBase {
  url: string;
  showExecutions?: boolean;
  executionId?: string;
  executionListHref?: string;
  executionHref?: (id: string) => string;
  billingModuleTransactionHref?: (id: string) => string;
}

export interface IComponentPropsExtended extends IComponentProps {}
