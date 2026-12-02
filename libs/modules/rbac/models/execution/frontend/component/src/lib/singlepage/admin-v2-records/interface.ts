import type { ReactNode } from "react";
import type { IModel } from "@sps/rbac/models/execution/sdk/model";
import type { ISpsComponentBase } from "@sps/ui-adapter";

export const variant = "admin-v2-records" as const;

export interface IComponentProps extends ISpsComponentBase {
  variant: typeof variant;
  isServer: false;
  executionId?: string;
}

export interface IComponentPropsExtended {
  execution: IModel;
  language: string;
  subjects: ReactNode;
  crmModuleTaskStages: ReactNode;
  billingModuleTransactions: ReactNode;
}
