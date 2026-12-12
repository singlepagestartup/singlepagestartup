export type { IModel } from "@sps/broadcast/relations/channels-to-messages/sdk/model";
import type { IModel } from "@sps/broadcast/relations/channels-to-messages/sdk/model";
import type { IComponentProps as IParentComponentProps } from "@sps/shared-frontend-components/singlepage/find/interface";

export const variant = "subscription" as const;

export interface IComponentProps extends IParentComponentProps<
  IModel,
  typeof variant
> {}

export interface IComponentPropsExtended extends IComponentProps {
  data: IModel[] | undefined;
}
