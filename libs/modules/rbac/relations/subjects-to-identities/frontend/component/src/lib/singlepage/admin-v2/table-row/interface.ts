export { type IModel } from "@sps/rbac/relations/subjects-to-identities/sdk/model";
import {
  IAdminRecord,
  IModel,
} from "@sps/rbac/relations/subjects-to-identities/sdk/model";
import {
  IComponentProps as IParentComponentProps,
  IComponentPropsExtended as IParentComponentPropsExtended,
} from "@sps/shared-frontend-components/singlepage/admin-v2/table-row/interface";

export const variant = "admin-v2-table-row" as const;

export interface IComponentProps extends IParentComponentProps<
  IModel,
  typeof variant
> {}

export interface IComponentPropsExtended extends IParentComponentPropsExtended<
  IModel,
  typeof variant,
  IComponentProps
> {}

export interface ISubjectsToIdentitiesRowProps<
  M extends IAdminRecord,
> extends Omit<
  IParentComponentPropsExtended<M, typeof variant>,
  "module" | "name"
> {
  onDelete?: (id: string) => void;
}
