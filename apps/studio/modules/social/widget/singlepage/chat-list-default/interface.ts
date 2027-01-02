import type { IComponentProps as ViewProps } from "../../../chat";
export type { SocialWidgetChatListDefaultProps } from "../../../chat/singlepage/chat-list-default/interface";
export const variant = "chat-list-default" as const;
export interface IComponentProps extends Omit<
  Extract<ViewProps, { variant: typeof variant }>,
  "variant"
> {
  variant?: typeof variant;
}
export interface IComponentPropsExtended extends IComponentProps {}
