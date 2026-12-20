import type { ISpsComponentBase } from "@sps/ui-adapter";
import type { IComponentProps as IRecordProps } from "../../admin-v2-records/interface";
export const variant = "admin-v2-form" as const;
export interface IComponentProps
  extends
    ISpsComponentBase,
    Pick<IRecordProps, "subjectAdminForm" | "billingModuleTransactionHref"> {
  variant: typeof variant;
  data?: { id: string };
}
export interface IComponentPropsExtended extends IComponentProps {}
