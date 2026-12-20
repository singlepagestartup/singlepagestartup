export { type IModel } from "@sps/social/relations/profiles-to-skills/sdk/model";
import { IModel } from "@sps/social/relations/profiles-to-skills/sdk/model";
import {
  IComponentProps as IParentComponentProps,
  IComponentPropsExtended as IParentComponentPropsExtended,
} from "@sps/shared-frontend-components/singlepage/admin-v2/table/interface";

export const variant = "admin-v2-table" as const;

export interface IComponentProps extends IParentComponentProps<
  IModel,
  typeof variant
> {
  defaultProfileId?: string;
  defaultSkillId?: string;
}

export interface IComponentPropsExtended extends IParentComponentPropsExtended<
  IModel,
  typeof variant,
  IComponentProps
> {}
