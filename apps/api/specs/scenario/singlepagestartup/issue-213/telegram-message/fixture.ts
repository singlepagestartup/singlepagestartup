import { randomInt, randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import type { FindServiceProps } from "@sps/shared-backend-api";
import { createScenarioAssembly } from "../../../test-utils/assembly";
import { getDrizzle } from "@sps/shared-backend-database-config";
import { createService } from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";
import { Service as ChatGrants } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/startup/social-module/chat/grants";
import { Table as Message } from "@sps/broadcast/models/message/backend/repository/database";
import { Table as Delivery } from "@sps/broadcast/relations/channels-to-messages/backend/repository/database";
import { apiPair, request } from "../api";

function only(column: string, value: string): FindServiceProps {
  return { params: { filters: { and: [{ column, method: "eq", value }] } } };
}

export async function telegramFixture() {
  const origins = apiPair();
  const subject = createService(createScenarioAssembly());
  const { social, broadcast } = subject.modules;
  const removals: (() => Promise<unknown>)[] = [];
  const cleanup = async () => {
    const errors: unknown[] = [];
    for (const remove of removals.reverse()) {
      try {
        await remove();
      } catch (error) {
        errors.push(error);
      }
    }
    if (errors.length)
      throw new AggregateError(errors, "Telegram fixture cleanup failed");
  };
  try {
    const actor = await subject.create({ data: { slug: randomUUID() } });
    removals.push(() => subject.delete({ id: actor.id }));
    const profile = await social.profile.create({
      data: { slug: randomUUID() },
    });
    removals.push(() => social.profile.delete({ id: profile.id }));
    const owner = await subject.module.subjectsToSocialModuleProfiles.create({
      data: { subjectId: actor.id, socialModuleProfileId: profile.id },
    });
    removals.push(() =>
      subject.module.subjectsToSocialModuleProfiles.delete({ id: owner.id }),
    );
    // No bot identity, destination account or external adapter is configured on this chat.
    const chat = await social.chat.create({
      data: { slug: randomUUID(), variant: "telegram" },
    });
    removals.push(() => social.chat.delete({ id: chat.id }));
    const membership = await social.profilesToChats.create({
      data: { profileId: profile.id, chatId: chat.id },
    });
    removals.push(() => social.profilesToChats.delete({ id: membership.id }));
    const thread = await social.thread.create({
      data: { slug: randomUUID(), variant: "default" },
    });
    removals.push(() => social.thread.delete({ id: thread.id }));
    const placement = await social.chatsToThreads.create({
      data: { chatId: chat.id, threadId: thread.id },
    });
    removals.push(() => social.chatsToThreads.delete({ id: placement.id }));
    const path = `/api/rbac/subjects/${actor.id}/social-module/profiles/${profile.id}/chats/${chat.id}/threads/${thread.id}/messages`;
    const first = randomInt(1000000000, 2000000000);
    const rows = () => social.chatsToMessages.find(only("chatId", chat.id));
    removals.push(async () => {
      const [channel] = await broadcast.channel.find(
        only("slug", "rbac-social-message-delivery"),
      );
      for (const { messageId } of await rows()) {
        if (channel) {
          const db = getDrizzle({});
          const jobs = await db
            .select({ id: Delivery.messageId })
            .from(Delivery)
            .where(
              and(
                eq(Delivery.channelId, channel.id),
                eq(Delivery.deliveryKey, messageId),
              ),
            );
          for (const job of jobs)
            await db
              .delete(Message)
              .where(
                and(eq(Message.id, job.id), eq(Message.payload, messageId)),
              );
        }
        await social.message.delete({ id: messageId });
      }
      if ((await rows()).length)
        throw new Error("Temporary chat still has messages");
    });
    // Telegram bootstrap normally grants the participant access to the exact
    // chat, thread and membership records. This fixture has no external bot.
    const roleId = await subject.protectedContent.personalRoleId(actor.id);
    removals.push(async () => {
      const { role } = subject.module;
      const { permission, rolesToPermissions } = role.module;
      const links = await rolesToPermissions.find(only("roleId", roleId));
      for (const { permissionId } of links) {
        const grant = await permission.findById({ id: permissionId });
        if (
          !grant ||
          grant.type !== "HTTP" ||
          (grant.method !== "GET" && grant.method !== "HEAD")
        ) {
          throw new Error("Unexpected Telegram fixture permission");
        }
        await subject.protectedContent.setRole(
          grant.path,
          [grant.method],
          roleId,
          false,
        );
      }
      if ((await rolesToPermissions.find(only("roleId", roleId))).length) {
        throw new Error("Temporary Telegram role still has permission links");
      }
      await role.delete({ id: roleId });
      if (await role.findById({ id: roleId })) {
        throw new Error("Temporary Telegram personal role still exists");
      }
    });
    await new ChatGrants(subject).telegramMember(
      chat.id,
      actor.id,
      membership.id,
    );
    const send = async (
      server: 0 | 1,
      offset = 0,
      description = "SPS replay check",
    ) => {
      const data = { sourceSystemId: String(first + offset), description };
      const { status, body } = await request<{
        data?: { id: string };
        message?: string;
        error?: string;
      }>(origins[server], { method: "POST", operator: true, path, data });
      return { status, id: body.data?.id, error: body.message ?? body.error };
    };
    const counts = async () => ({
      chat: (await rows()).length,
      thread: (await social.threadsToMessages.find(only("threadId", thread.id)))
        .length,
      author: (
        await social.profilesToMessages.find(only("profileId", profile.id))
      ).length,
    });
    return { send, counts, cleanup };
  } catch (error) {
    await cleanup();
    throw error;
  }
}
