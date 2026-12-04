export { type IModel } from "@sps/rbac/relations/subjects-to-identities/sdk/model";
import type { IProviderAssociationSettings } from "@sps/rbac/models/subject/sdk/model/src/lib/provider-connections";
import type { IModel } from "@sps/rbac/relations/subjects-to-identities/sdk/model";
import {
  IComponentProps as IParentComponentProps,
  IComponentPropsExtended as IParentComponentPropsExtended,
} from "@sps/shared-frontend-components/singlepage/admin-v2/form/interface";

export const variant = "admin-v2-form" as const;

export interface IAssociationEndpoints {
  subjectId?: string;
  identityId?: string;
}

export type IComponentProps = IParentComponentProps<
  Pick<IModel, "id"> & Partial<IModel>,
  typeof variant
> &
  IAssociationEndpoints;

export type IComponentPropsExtended = IParentComponentPropsExtended<
  IModel,
  typeof variant
> &
  IAssociationEndpoints;

export interface IProviderAssociation {
  actorSubjectId: string;
  storeId: string;
  connection: IProviderAssociationSettings["connections"][number];
  assignment?: IProviderAssociationSettings["assignments"][number];
}
