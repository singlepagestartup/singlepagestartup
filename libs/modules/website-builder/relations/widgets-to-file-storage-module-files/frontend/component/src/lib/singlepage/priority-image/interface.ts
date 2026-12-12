import type { IModel } from "@sps/website-builder/relations/widgets-to-file-storage-module-files/sdk/model";
import type { IComponentProps as IParentComponentProps } from "@sps/shared-frontend-components/singlepage/default/interface";

export const variant = "priority-image" as const;

export interface IComponentProps extends IParentComponentProps<
  IModel,
  typeof variant
> {}
