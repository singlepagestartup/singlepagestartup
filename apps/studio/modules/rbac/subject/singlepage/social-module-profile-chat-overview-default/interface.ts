import type { IComponentProps as WidgetProps } from "../../../../social/widget";
type IProps = Omit<
  Extract<WidgetProps, { variant: "chat-overview-default" }>,
  "variant"
> & { id: string; denied?: boolean };
export const variant = "social-module-profile-chat-overview-default" as const;
export interface IComponentProps extends IProps {
  variant?: typeof variant;
}
export interface IComponentPropsExtended extends IComponentProps {}
