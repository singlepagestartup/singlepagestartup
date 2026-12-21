import type { ITaskRecord } from "@sps/crm/models/task/sdk/model";
import type {
  IComponentProps as IParentComponentProps,
  IComponentPropsExtended as IParentComponentPropsExtended,
} from "@sps/shared-frontend-components/singlepage/admin-v2/select-input/interface";
export const variant = "admin-v2-select-input" as const;
export interface IComponentProps extends IParentComponentProps<
  ITaskRecord,
  typeof variant
> {}
export interface IComponentPropsExtended extends IParentComponentPropsExtended<
  ITaskRecord,
  typeof variant,
  IComponentProps
> {}
