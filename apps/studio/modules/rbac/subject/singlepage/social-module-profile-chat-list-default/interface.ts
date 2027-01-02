import type { Ref } from "react";
import type { IComponentProps as WidgetProps } from "../../../../social/widget";
type IProps = Omit<
  Extract<WidgetProps, { variant: "chat-list-default" }>,
  "variant"
> & { id: string; listRef?: Ref<HTMLDivElement> };
export const variant = "social-module-profile-chat-list-default" as const;
export interface IComponentProps extends IProps {
  variant?: typeof variant;
}
export interface IComponentPropsExtended extends IComponentProps {}
