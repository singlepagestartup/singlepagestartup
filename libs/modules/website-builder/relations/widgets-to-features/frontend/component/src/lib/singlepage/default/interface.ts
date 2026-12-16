export { type IModel } from "@sps/website-builder/relations/widgets-to-features/sdk/model";
import { IModel } from "@sps/website-builder/relations/widgets-to-features/sdk/model";
import type { IModel as IFeature } from "@sps/website-builder/models/feature/sdk/model";
import {
  IComponentProps as IParentComponentProps,
  IComponentPropsExtended as IParentComponentPropsExtended,
} from "@sps/shared-frontend-components/singlepage/default/interface";

export const variant = "default" as const;

export interface IComponentProps extends IParentComponentProps<
  IModel,
  typeof variant
> {
  feature?: IFeature;
  selectionGroupId?: string;
  initiallySelected?: boolean;
}

export interface IComponentPropsExtended extends IParentComponentPropsExtended<
  IModel,
  typeof variant,
  IComponentProps
> {}
