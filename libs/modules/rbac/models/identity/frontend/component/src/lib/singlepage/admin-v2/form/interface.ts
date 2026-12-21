export { type IModel } from "@sps/rbac/models/identity/sdk/model";
import { IModel } from "@sps/rbac/models/identity/sdk/model";
import {
  IComponentProps as IParentComponentProps,
  IComponentPropsExtended as IParentComponentPropsExtended,
} from "@sps/shared-frontend-components/singlepage/admin-v2/form/interface";
import { ReactNode } from "react";
import { ISpsComponentBase } from "@sps/ui-adapter";

export const variant = "admin-v2-form" as const;

interface IRelationProps {
  providerIdentity?: boolean;
  subjectsToIdentities?: (
    props: ISpsComponentBase & { data?: IModel },
  ) => ReactNode;
}

export type IComponentProps = IParentComponentProps<
  Pick<IModel, "id"> & Partial<IModel>,
  typeof variant
> &
  IRelationProps;

export type IComponentPropsExtended = IParentComponentPropsExtended<
  IModel,
  typeof variant
> &
  IRelationProps;
