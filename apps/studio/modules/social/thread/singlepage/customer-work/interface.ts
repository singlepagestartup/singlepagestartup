import type { ReactNode } from "react";
import type { SocialWidgetChatOverviewDefaultProps } from "../../../widget/singlepage/chat-overview-default/interface";
import type { SocialPreviewAttachment } from "../../../widget/singlepage/chat-overview-default/utils";

export const variant = "customer-work";

export interface IWorkMessage {
  id: string;
  author: string;
  kind: "customer" | "operator" | "event";
  body: string;
  attachments?: SocialPreviewAttachment[];
}

export interface IWorkResultFile {
  id: string;
  filename: string;
  title: string;
  sections: readonly string[];
  pages: number;
}

export interface IComponentProps {
  variant?: typeof variant;
  renderChat: (
    props: Pick<SocialWidgetChatOverviewDefaultProps, "chat" | "conversation">,
  ) => ReactNode;
  title: string;
  reference: string;
  orderId?: string;
  operator: string;
  handoff: "assistant" | "pending" | "manager";
  messages: readonly IWorkMessage[];
  files?: readonly IWorkResultFile[];
  resultStatus?: "preparing" | "awaiting-payment" | "declined" | "paid";
  price: number;
  delivery?: ReactNode;
  onSend: (message: string, attachments: SocialPreviewAttachment[]) => void;
  onHandoff: () => void;
  onAddToCart?: () => void;
  onCheckout: () => void;
}

export interface IComponentPropsExtended extends IComponentProps {}
