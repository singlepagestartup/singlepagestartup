"use client";

import { useCallback, useRef } from "react";
import { api } from "@sps/rbac/models/subject/sdk/client";
import {
  CLOSED_THREAD_VARIANT,
  SUPPORT_THREAD_VARIANT,
} from "@sps/social/models/thread/sdk/model";
import { Composer } from "./Composer";
import { MessageTimelineSection } from "./MessageTimelineSection";
import type { IChatDialog, IComponentProps } from "../interface";
import { variant } from "../interface";
import { useThreadMessagesRefetch } from "../hooks/use-thread-messages-refetch";
import { isChatAccessError } from "../utils";

interface IProps extends Pick<
  IComponentProps,
  | "language"
  | "socialModuleChat"
  | "socialModuleProfile"
  | "socialModuleThread"
  | "socialModuleThreadId"
> {
  dialog: IChatDialog;
  subjectId: string;
}

const noSkills: never[] = [];
function ignore() {}

export function CompactChat(props: IProps) {
  const scope = {
    socialModuleChatId: props.socialModuleChat.id,
    socialModuleProfileId: props.socialModuleProfile.id,
    socialModuleThreadId: props.socialModuleThreadId,
    subjectId: props.subjectId,
  };
  const threadMessagesCache = useThreadMessagesRefetch(scope);
  const markShouldScrollToBottomRef = useRef(ignore);
  const markShouldScrollToBottom = useCallback(
    () => markShouldScrollToBottomRef.current(),
    [],
  );
  const onButtonSelect = props.dialog.onButtonSelect;
  const onDialogButton = useCallback(
    async (messageId: string, value: string) => {
      markShouldScrollToBottom();
      await onButtonSelect(messageId, value);
    },
    [markShouldScrollToBottom, onButtonSelect],
  );
  const thread = props.socialModuleThread;
  const isClosed = thread.variant === CLOSED_THREAD_VARIANT;
  const isCustomerWork =
    thread.variant !== SUPPORT_THREAD_VARIANT &&
    !props.socialModuleChat.taskChatStaff &&
    (props.socialModuleChat.variant === "customer-work" ||
      thread.hasCustomerWork === true);
  const workResult = api.customerWorkForThread({
    id: props.subjectId,
    threadId: isCustomerWork ? thread.id : "",
  });
  const work =
    isCustomerWork &&
    workResult.data?.chatId === scope.socialModuleChatId &&
    workResult.data.threadId === thread.id &&
    !isChatAccessError(workResult.error)
      ? workResult.data
      : undefined;
  const allowsConsultationFiles = Boolean(work && !work.orderId);

  return (
    <section
      data-module="rbac"
      data-model="subject"
      data-id={props.subjectId}
      data-variant={variant}
      aria-label={
        thread.title || (props.language === "ru" ? "Переписка" : "Conversation")
      }
      className="flex min-h-0 min-w-0 flex-1 flex-col bg-card"
    >
      <MessageTimelineSection
        {...scope}
        isCustomerWork={isCustomerWork}
        orderWork={work}
        participants={props.socialModuleChat.participants}
        language={props.language}
        markShouldScrollToBottomRef={markShouldScrollToBottomRef}
        onDialogButton={onDialogButton}
        threadMessagesCache={threadMessagesCache}
      />
      <Composer
        {...scope}
        dialog={props.dialog}
        stageSkills={work?.stageSkills}
        messageInput={
          isClosed || allowsConsultationFiles
            ? { ...work?.messageInput, attachments: !isClosed }
            : work?.messageInput
        }
        loadingMessageInput={
          isCustomerWork && !isClosed && workResult.isPending
        }
        isCustomerWork={isCustomerWork}
        canUseKnowledge={false}
        clearSelectedSkills={ignore}
        isArtificialIntelligenceOpponent={false}
        isSkillOptionsLoading={false}
        language={props.language}
        markShouldScrollToBottom={markShouldScrollToBottom}
        onRemoveSelectedSkill={ignore}
        onSkillSelect={ignore}
        profileSkills={noSkills}
        registerFocusComposerTextArea={ignore}
        selectedSkillIds={noSkills}
        selectedSkills={noSkills}
        syncSelectedSkillsToDescription={ignore}
        threadMessagesCache={threadMessagesCache}
      />
    </section>
  );
}
