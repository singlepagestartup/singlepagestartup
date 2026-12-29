import { withConsistencyTransaction } from "@sps/shared-backend-api";
import type { Service as SubjectService } from "../../../index";

export interface IChatActivity {
  lastMessageAt: string | null;
  unreadCount: number;
}

const emptyActivity: IChatActivity = { lastMessageAt: null, unreadCount: 0 };

interface ISubject {
  chatActivityRead: SubjectService["chatActivityRead"];
  repository: SubjectService["repository"];
  modules: {
    social: {
      profilesToMessages: Pick<
        SubjectService["modules"]["social"]["profilesToMessages"],
        "markRead"
      >;
    };
  };
}

export class Service {
  constructor(readonly subject: ISubject) {}

  async forChats<T extends { id: string }>(
    subjectId: string,
    chats: T[],
    profileId?: string,
  ) {
    const activity = await this.subject.chatActivityRead.socialThreadActivity({
      subjectId,
      profileId,
      chatIds: chats.map(({ id }) => id),
    });
    const activityByChat = new Map<string, IChatActivity>();
    for (const { chatId, lastMessageAt, unreadCount } of activity) {
      const previous = activityByChat.get(chatId) ?? emptyActivity;
      activityByChat.set(chatId, {
        lastMessageAt:
          lastMessageAt > (previous.lastMessageAt ?? "")
            ? lastMessageAt
            : previous.lastMessageAt,
        unreadCount: previous.unreadCount + unreadCount,
      });
    }
    return chats.map((chat) => ({
      ...chat,
      ...(activityByChat.get(chat.id) ?? emptyActivity),
    }));
  }

  async forThreads<T extends { id: string }>(
    subjectId: string,
    chatId: string,
    threads: T[],
    profileId?: string,
  ) {
    const activity = await this.subject.chatActivityRead.socialThreadActivity({
      subjectId,
      profileId,
      chatIds: [chatId],
      threadIds: threads.map(({ id }) => id),
    });
    const activityByThread = new Map(
      activity.map((row) => [row.threadId, row]),
    );
    return threads.map((thread) => {
      const row = activityByThread.get(thread.id);
      return {
        ...thread,
        lastMessageAt: row?.lastMessageAt ?? null,
        unreadCount: row?.unreadCount ?? 0,
        lastMessagePreview:
          row?.lastMessagePreview
            ?.replace(/\*\*([^*]+)\*\*/g, "$1")
            .replace(/\s+/g, " ")
            .trim() || null,
        lastMessageAuthorId: row?.lastMessageAuthorId ?? null,
        lastMessageHasFiles: row?.lastMessageHasFiles ?? false,
      };
    });
  }

  async markRead(input: {
    subjectId: string;
    chatId: string;
    profileId?: string;
    threadId: string;
    messageId: string;
  }) {
    const profileId = await withConsistencyTransaction(
      this.subject.repository.db,
      async () => {
        const reader =
          await this.subject.chatActivityRead.readableMessageProfile(input);
        await this.subject.modules.social.profilesToMessages.markRead({
          profileId: reader,
          messageId: input.messageId,
        });
        return reader;
      },
    );
    const activity = await this.subject.chatActivityRead.socialThreadActivity({
      subjectId: input.subjectId,
      profileId,
      chatIds: [input.chatId],
    });
    return {
      threadId: input.threadId,
      unreadCount:
        activity.find((row) => row.threadId === input.threadId)?.unreadCount ??
        0,
      chatUnreadCount: activity.reduce(
        (count, row) => count + row.unreadCount,
        0,
      ),
    };
  }
}
