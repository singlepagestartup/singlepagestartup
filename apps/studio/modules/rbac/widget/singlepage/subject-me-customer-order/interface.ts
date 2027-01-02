import type { IComponentProps as SocialWidgetProps } from "../../../../social/widget";
type Chat = Extract<SocialWidgetProps, { variant: "chat-overview-default" }>;
type Messages = NonNullable<Chat["conversation"]>["messages"];
import type { IComponentProps as ISubjectProps } from "../../../subject/singlepage/me/ecommerce-module/order/detail/customer-default/interface";
export const variant = "subject-me-customer-order" as const;
export interface IComponentProps extends Omit<ISubjectProps, "variant"> {
  variant?: typeof variant;
  repeatHref?: string;
  supportMessages?: Messages;
  onMessage?: (message: Messages[number]) => void;
  canOpenSupport?: boolean;
}
export interface IComponentPropsExtended extends IComponentProps {}
