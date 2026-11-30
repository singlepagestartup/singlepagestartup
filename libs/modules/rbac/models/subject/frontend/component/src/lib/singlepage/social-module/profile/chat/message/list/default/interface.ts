export { type IModel } from "@sps/rbac/models/subject/sdk/model";
import type {
  ICustomerWorkView,
  IModel,
} from "@sps/rbac/models/subject/sdk/model";
import {
  IModel as ISocialModuleProfile,
  type IProfileAvatar,
} from "@sps/social/models/profile/sdk/model";
import { ISpsComponentBase } from "@sps/ui-adapter";
import { type IResult } from "@sps/rbac/models/subject/sdk/server";
import type { ReactNode, Ref } from "react";

export const variant =
  "social-module-profile-chat-message-list-default" as const;

export interface IComponentProps extends ISpsComponentBase {
  language: string;
  data: IModel;
  socialModuleProfile: ISocialModuleProfile;
  artificialIntelligenceOpponentProfile?: ISocialModuleProfile | null;
  knowledgeAssistantProfile?: ISocialModuleProfile | null;
  socialModuleChat: IResult["ISocialModuleProfileFindByIdChatFindByIdResult"];
  socialModuleThread: IResult["ISocialModuleChatFindByIdThreadFindResult"][number];
  socialModuleThreadId: string;
  supportHref?: string;
  navigation?: ReactNode;
  dialog?: IChatDialog;
  onOrderThreadOpen?: IOrderThreadOpen;
  profileOpenRef?: Ref<IChatProfileOpen>;
  variant: typeof variant;
  className?: string;
}

export interface IChatDialog {
  onSendMessage: (text: string, files: File[]) => Promise<boolean>;
  onButtonSelect: (messageId: string, value: string) => Promise<boolean>;
  isSending: boolean;
}

export interface IOrderThreadOpen {
  (order: Pick<ICustomerWorkView, "chatId" | "threadId">): void;
}

/**
 * Message/action data types for the timeline boundary. The queries that
 * produce them live INSIDE MessageTimelineSection (issue #195): the chat
 * shell never receives message arrays as props, so cache appends/refetches
 * rerender only the timeline area.
 */
export type ISocialModuleMessages =
  IResult["ISocialModuleProfileFindByIdChatFindByIdThreadFindByIdMessageFindResult"];

export type ISocialModuleActions =
  IResult["ISocialModuleProfileFindByIdChatFindByIdActionFindResult"];

export type ISocialModuleMessagesAndActionsQuery = (
  | {
      type: "message";
      data: ISocialModuleMessages[0];
    }
  | {
      type: "action";
      data: ISocialModuleActions[0];
    }
)[];

export interface IChatAttachmentDownload {
  (
    messageId: string,
    attachmentId: string,
    signal?: AbortSignal,
    maxBytes?: number,
  ): Promise<Blob>;
}

export interface IComponentPropsExtended extends IComponentProps {}

export interface IChatProfileOpen {
  (
    profile: ISocialModuleProfile,
    trigger: HTMLButtonElement,
    avatar?: IProfileAvatar | null,
    displayName?: string,
  ): void;
}
