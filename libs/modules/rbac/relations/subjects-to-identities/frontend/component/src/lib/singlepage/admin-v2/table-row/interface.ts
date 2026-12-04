export { type IModel } from "@sps/rbac/relations/subjects-to-identities/sdk/model";
import type { IAdminRecord } from "@sps/rbac/relations/subjects-to-identities/sdk/model";
import {
  IComponentProps as IParentComponentProps,
  IComponentPropsExtended as IParentComponentPropsExtended,
} from "@sps/shared-frontend-components/singlepage/admin-v2/table-row/interface";

import type { IProviderAssociation } from "../form/interface";

export const variant = "admin-v2-table-row" as const;

export interface IComponentProps extends IParentComponentProps<
  IAdminRecord,
  typeof variant
> {}

export interface IComponentPropsExtended extends IParentComponentPropsExtended<
  IAdminRecord,
  typeof variant,
  IComponentProps
> {}

export interface ISubjectsToIdentitiesRowProps<
  M extends IAdminRecord,
> extends Omit<
  IParentComponentPropsExtended<M, typeof variant>,
  "module" | "name"
> {
  onDelete?: (id: string) => unknown;
  provider?: IProviderAssociation;
}
