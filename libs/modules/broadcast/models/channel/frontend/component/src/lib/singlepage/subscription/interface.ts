export type { IModel } from "@sps/broadcast/models/channel/sdk/model";
import type { IModel } from "@sps/broadcast/models/channel/sdk/model";
import type { IComponentProps as IParentComponentProps } from "@sps/shared-frontend-components/singlepage/default/interface";

export const variant = "subscription" as const;

export interface IComponentProps extends IParentComponentProps<
  IModel,
  typeof variant
> {}

export interface IComponentPropsExtended extends IComponentProps {
  data: IModel;
}

export interface IClientComponentProps {
  language: IComponentProps["language"];
  channelId: IModel["id"];
}
