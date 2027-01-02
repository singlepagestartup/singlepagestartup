import type { IComponentProps as ViewProps } from "../../../chat";
export type { SocialWidgetChatOverviewDefaultProps } from "../../../chat/singlepage/chat-overview-default/interface";
export const variant = "chat-overview-default" as const;
export interface IComponentProps extends Omit<
  Extract<ViewProps, { variant: typeof variant }>,
  "variant"
> {
  variant?: typeof variant;
}
export interface IComponentPropsExtended extends IComponentProps {}
