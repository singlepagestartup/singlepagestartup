import type { ISpsComponentBase } from "@sps/ui-adapter";
import type { IComponentProps as IDetailsProps } from "../details/interface";
export const variant = "admin-v2-form" as const;
export interface IComponentProps
  extends
    ISpsComponentBase,
    Pick<IDetailsProps, "subjectAdminForm" | "billingModuleTransactionHref"> {
  variant: typeof variant;
  data?: { id: string };
}
export interface IComponentPropsExtended extends IComponentProps {}
