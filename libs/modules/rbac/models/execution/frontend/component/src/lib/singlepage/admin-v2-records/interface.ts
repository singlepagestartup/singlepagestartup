import type { ReactNode } from "react";
import type { IModel } from "@sps/rbac/models/execution/sdk/model";
import type { IModel as ISubjectParticipation } from "@sps/rbac/relations/subjects-to-executions/sdk/model";
import type { IReadOnlyTableNavigation } from "@sps/shared-frontend-components/singlepage/admin-v2/table/interface";
import type { ISpsComponentBase } from "@sps/ui-adapter";

export const variant = "admin-v2-records" as const;

export interface IComponentProps extends ISpsComponentBase {
  variant: typeof variant;
  isServer: false;
  executionId?: string;
  executionListHref?: string;
  executionHref?: (id: string) => string;
  billingModuleTransactionHref?: (id: string) => string;
  subjectAdminForm?: IReadOnlyTableNavigation<ISubjectParticipation>["leftModelAdminForm"];
}

export interface IComponentPropsExtended {
  execution: IModel;
  language: string;
  subjects: ReactNode;
  crmModuleTaskStages: ReactNode;
  billingModuleTransactions: ReactNode;
}
