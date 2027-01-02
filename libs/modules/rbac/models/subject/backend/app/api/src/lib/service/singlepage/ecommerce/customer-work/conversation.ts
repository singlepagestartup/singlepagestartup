import type { ITaskHistoryEvent as TaskHistory } from "@sps/ecommerce/relations/orders-to-crm-module-tasks-to-stages/sdk/model/src/lib/workflow";
import { readOrderPaymentNotice } from "@sps/rbac/models/subject/sdk/model/src/lib/order-work";
import { taskChatStaffAuthor } from "@sps/rbac/models/subject/sdk/model";
import {
  isSocialMessageExcludedFromOpenRouter,
  type IModel as SocialMessage,
} from "@sps/social/models/message/sdk/model";
import type { IModel as SocialProfile } from "@sps/social/models/profile/sdk/model";
import { z } from "zod";
import type { Service as SubjectService } from "../../index";
import { customerWorkInputText, isMemoryOnlyMessage } from "./knowledge";
import { customerWorkAttachments } from "./media";

export interface IWorkInput extends Pick<
  TaskHistory,
  | "id"
  | "taskId"
  | "stageId"
  | "kind"
  | "pending"
  | "queuedAt"
  | "revision"
  | "assignmentRevision"
  | "detail"
  | "createdAt"
  | "actorKind"
  | "operationKey"
  | "causeId"
> {
  messageId?: string;
  variant?: TaskHistory["variant"];
}

export interface IMessageEntry {
  message: SocialMessage;
  profileId: string | null;
  profile: SocialProfile | null;
  linkedAt: Date;
}

export interface IWorkChannel {
  chatId: string;
  threadId: string;
}

export const replyEventSchema = z.object({
  id: z.uuid(),
  taskId: z.uuid(),
  revision: z.number().int().positive(),
});

export interface IReplyEvent extends z.infer<typeof replyEventSchema> {}

interface ISkillTurn {
  messageId: string;
  speaker: "customer" | "staff" | "employee";
  text: string;
  attachments: { name: string; mimeType: string }[];
}

export class Service {
  constructor(private readonly subject: SubjectService) {}

  private async readEntries(
    channel: IWorkChannel,
    boundary: { messageId?: string; through?: Date },
  ) {
    const rows = await this.subject.workspaceRead.workConversationHistory({
      ...channel,
      ...boundary,
    });
    return rows
      .filter(
        ({ profileId, message }) =>
          profileId || readOrderPaymentNotice(message),
      )
      .map((row) => ({ ...row, profile: null }));
  }

  entries(channel: IWorkChannel, event: IWorkInput) {
    return this.readEntries(channel, {
      messageId: event.detail.messageId,
      through: event.createdAt,
    });
  }

  current(channel: IWorkChannel) {
    return this.readEntries(channel, { through: new Date() });
  }

  async throughMessage(channel: IWorkChannel, messageId: string) {
    const entries = await this.readEntries(channel, { messageId });
    if (entries.at(-1)?.message.id !== messageId) {
      throw new Error("Conflict error. The triggering message is unavailable");
    }
    return entries;
  }

  history(entries: IMessageEntry[], triggerIndex: number, event: IWorkInput) {
    const sequence = new Map(
      entries.map(({ message }, index) => [message.id, index]),
    );
    return entries.flatMap((entry, index) => {
      const { message } = entry;
      const origin = replyEventSchema.safeParse(
        message.metadata?.customerWorkReplyEvent,
      ).data;
      const included =
        triggerIndex < 0
          ? entry.linkedAt <= event.createdAt
          : index <= triggerIndex ||
            Boolean(
              origin &&
              origin.taskId === event.taskId &&
              (sequence.get(origin.id) ?? Infinity) < triggerIndex,
            );
      if (!included || (origin && origin.id === event.id)) {
        return [];
      }
      const isInput = Boolean(
        entry.profileId &&
        !message.workReplyKey &&
        !isSocialMessageExcludedFromOpenRouter(message.metadata) &&
        !isMemoryOnlyMessage(message.description, message.metadata),
      );
      return [
        {
          entry,
          isInput,
          customerInput: isInput && !taskChatStaffAuthor(message),
        },
      ];
    });
  }

  isParticipantInput(
    event: IWorkInput,
    entry: IMessageEntry,
    buyerProfiles: Set<string>,
  ) {
    if (
      !entry.profileId ||
      entry.message.workReplyKey ||
      isSocialMessageExcludedFromOpenRouter(entry.message.metadata)
    ) {
      return false;
    }
    const staffAuthor = taskChatStaffAuthor(entry.message);
    if (event.kind === "staff-message") {
      return Boolean(staffAuthor);
    }
    return (
      !staffAuthor &&
      buyerProfiles.has(entry.profileId) &&
      !isMemoryOnlyMessage(entry.message.description, entry.message.metadata)
    );
  }

  forSkillSelection(input: {
    entries: IMessageEntry[];
    event: IWorkInput;
    buyerProfiles: Set<string>;
    agentProfileId: string;
  }) {
    const { entries, event, buyerProfiles, agentProfileId } = input;
    const messageId = event.detail.messageId;
    const index = entries.findIndex(({ message }) => message.id === messageId);
    const trigger = entries[index];
    if (
      (event.kind === "customer-message" || event.kind === "staff-message") &&
      (!trigger || !this.isParticipantInput(event, trigger, buyerProfiles))
    ) {
      return undefined;
    }
    const transcript: ISkillTurn[] = [];
    for (const { entry, isInput } of this.history(entries, index, event)) {
      const { message, profileId } = entry;
      if (isSocialMessageExcludedFromOpenRouter(message.metadata)) {
        continue;
      }
      let speaker: ISkillTurn["speaker"];
      if (isInput && taskChatStaffAuthor(message)) {
        speaker = "staff";
      } else if (isInput && profileId && buyerProfiles.has(profileId)) {
        speaker = "customer";
      } else if (message.workReplyKey && profileId === agentProfileId) {
        speaker = "employee";
      } else {
        continue;
      }
      const text =
        speaker === "customer"
          ? customerWorkInputText(message.description, message.metadata).trim()
          : (message.description?.trim() ?? "");
      const attachments =
        speaker === "employee"
          ? []
          : customerWorkAttachments(message).map(({ name, mimeType }) => ({
              name,
              mimeType,
            }));
      if (text || attachments.length) {
        transcript.push({ messageId: message.id, speaker, text, attachments });
      }
    }
    const authored = transcript.filter(({ speaker }) => speaker !== "employee");
    const current = messageId
      ? authored.find((turn) => turn.messageId === messageId)
      : authored.at(-1);
    if (!current) {
      return undefined;
    }
    return {
      question: current.text,
      turns: transcript.map(({ messageId: id, ...turn }) => ({
        ...turn,
        current: id === current.messageId,
      })),
    };
  }
}
