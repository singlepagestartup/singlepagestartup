import {
  AI_EXECUTION_ACTION_VARIANT,
  customerWorkReplyFailureNoticeKey,
} from "@sps/rbac/models/subject/sdk/model";
import type {
  ISocialModuleActions,
  ISocialModuleMessages,
  ISocialModuleMessagesAndActionsQuery,
} from "./interface";

type TimelineItem = ISocialModuleMessagesAndActionsQuery[number];

function getTime(value?: string | Date | null) {
  if (!value) {
    return 0;
  }

  const time = new Date(value).getTime();

  if (Number.isNaN(time)) {
    return 0;
  }

  return time;
}

function getFallbackSortKey(item: TimelineItem) {
  return `${item.type}:${item.data.id || ""}`;
}

export function sortSocialModuleMessagesAndActions(items: TimelineItem[]) {
  function isTyping(item: TimelineItem) {
    return (
      item.type === "action" &&
      (item.data.variant === "typing" ||
        (item.data.variant === "ai-execution" &&
          item.data.payload?.phase === "reply_generation" &&
          item.data.payload?.status === "running"))
    );
  }
  return items.slice().sort((a, b) => {
    const typingOrder = Number(isTyping(a)) - Number(isTyping(b));
    if (typingOrder) return typingOrder;
    const timeDiff = getTime(a.data.createdAt) - getTime(b.data.createdAt);

    if (timeDiff !== 0) {
      return timeDiff;
    }

    return getFallbackSortKey(a).localeCompare(getFallbackSortKey(b));
  });
}

export function createSocialModuleMessagesAndActionsQuery(props: {
  socialModuleMessages?: ISocialModuleMessages;
  socialModuleActions?: ISocialModuleActions;
}) {
  if (!props.socialModuleMessages) {
    return [];
  }

  // Messages and progress refresh independently. A saved reply supersedes
  // only its own progress action, including one still cached as running.
  const savedReplies = new Set(
    props.socialModuleMessages
      .filter(
        (message) =>
          message.variant === "customer-work" && message.workReplyKey,
      )
      .map((message) => message.workReplyKey),
  );
  const actions = (props.socialModuleActions ?? []).filter((action) => {
    const runId = action.payload?.runId;
    return (
      action.variant !== AI_EXECUTION_ACTION_VARIANT ||
      action.payload?.phase !== "reply_generation" ||
      typeof runId !== "string" ||
      !runId.startsWith("reply:") ||
      !savedReplies.has(
        customerWorkReplyFailureNoticeKey(runId.slice("reply:".length)),
      )
    );
  });

  return sortSocialModuleMessagesAndActions([
    ...props.socialModuleMessages.map((socialModuleMessage) => {
      return {
        type: "message" as const,
        data: socialModuleMessage,
      };
    }),
    ...actions.map((socialModuleAction) => {
      return {
        type: "action" as const,
        data: socialModuleAction,
      };
    }),
  ]);
}
