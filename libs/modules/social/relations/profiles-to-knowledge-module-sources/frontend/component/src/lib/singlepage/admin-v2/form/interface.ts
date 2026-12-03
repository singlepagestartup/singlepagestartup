import { type IModel as SourceRelation } from "@sps/social/relations/profiles-to-knowledge-module-sources/sdk/model";
import {
  IComponentProps as IParentComponentProps,
  IComponentPropsExtended as IParentComponentPropsExtended,
} from "@sps/shared-frontend-components/singlepage/admin-v2/form/interface";

export interface IModel extends SourceRelation {
  storeId?: string | null;
  offerId?: string | null;
  projectId?: string | null;
}

export const variant = "admin-v2-form" as const;

export type IComponentProps = IParentComponentProps<IModel, typeof variant>;

export type IComponentPropsExtended = IParentComponentPropsExtended<
  IModel,
  typeof variant,
  IComponentProps
>;
