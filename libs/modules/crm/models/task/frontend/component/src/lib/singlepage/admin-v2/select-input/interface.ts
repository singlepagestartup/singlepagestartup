import type { IAdminRecord } from "@sps/crm/models/task/sdk/model";
import type {
  IComponentProps as IParentComponentProps,
  IComponentPropsExtended as IParentComponentPropsExtended,
} from "@sps/shared-frontend-components/singlepage/admin-v2/select-input/interface";
export const variant = "admin-v2-select-input" as const;
export interface IComponentProps extends IParentComponentProps<
  IAdminRecord,
  typeof variant
> {}
export interface IComponentPropsExtended extends IParentComponentPropsExtended<
  IAdminRecord,
  typeof variant,
  IComponentProps
> {}
