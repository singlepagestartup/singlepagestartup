import type { ISpsComponentBase } from "@sps/ui-adapter";
import type { IComponentProps as IDetailsProps } from "../details/interface";

export const variant = "admin-v2-table" as const;

export interface IComponentProps
  extends
    ISpsComponentBase,
    Pick<IDetailsProps, "subjectAdminForm" | "billingModuleTransactionHref"> {
  variant: typeof variant;
  isServer: false;
  executionHref?: (id: string) => string;
}
