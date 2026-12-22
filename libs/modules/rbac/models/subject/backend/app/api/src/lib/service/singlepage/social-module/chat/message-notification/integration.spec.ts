/**
 * BDD Scenario: delivery of a chat notification.
 * Given a recipient with a linked sign-in email and an active socket,
 * When the message is delivered again or a new message arrives offline,
 * Then delivery is idempotent and only the offline message uses email.
 */
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import {
  createAppAssembly,
  withConsistencyDatabase,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { Provider as KvProvider } from "@sps/providers-kv";
import { DATABASE_OPTIONS, KV_PROVIDER } from "@sps/shared-utils";
import { createServices } from "@sps/notification/backend/app/api/src/lib/services";
import { Table as Notification } from "@sps/notification/models/notification/backend/repository/database";
import { Table as Identity } from "@sps/rbac/models/identity/backend/repository/database";
import { Table as Subject } from "@sps/rbac/models/subject/backend/repository/database";
import { Table as SubjectIdentity } from "@sps/rbac/relations/subjects-to-identities/backend/repository/database";
import { createService as createIdentities } from "@sps/rbac/relations/subjects-to-identities/backend/app/api/src/lib/bootstrap";
import { configureSubjectRecordAccess } from "../../../../../bootstrap";
import { MessageNotification } from "../../../../startup/social-module/chat/message-notification";

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) kv.client.disconnect();
});

it("persists one delivery per subject and message and selects the linked login email when offline", async () => {
  expect(["localhost", "127.0.0.1", "::1"]).toContain(DATABASE_OPTIONS.host);
  const db = getDrizzle({});
  const assembly = createAppAssembly();
  configureSubjectRecordAccess(assembly);
  const notification = createServices(assembly);
  const send = jest
    .spyOn(notification.notification, "send")
    .mockResolvedValue(null);
  const identities = createIdentities(assembly);
  const scoped = {
    messageDelivery: { canNotifyHuman: jest.fn(async () => true) },
    module: { subjectsToIdentities: identities },
    modules: { notification },
  };
  const sockets = { send: jest.fn(async () => true) };
  const service = new MessageNotification(
    scoped as never,
    sockets,
    "sender@example.test",
  );
  const subjectId = randomUUID();
  const email = `${subjectId}@example.test`;
  const recipient = {
    subjectId,
    profileId: randomUUID(),
    chatId: randomUUID(),
    threadId: randomUUID(),
    messageId: randomUUID(),
  };
  const rollback = new Error("Rollback notification delivery fixtures");

  await expect(
    db.transaction((tx) =>
      withConsistencyDatabase(tx, async () => {
        await tx.insert(Subject).values({ id: subjectId, slug: subjectId });
        const [guest, login] = await tx
          .insert(Identity)
          .values([
            { provider: "email", email: `guest-${email}` },
            { provider: "email_and_password", email },
          ])
          .returning();
        await tx.insert(SubjectIdentity).values([
          { subjectId, identityId: guest.id, orderIndex: 0 },
          { subjectId, identityId: login.id, orderIndex: 1 },
        ]);

        await service.deliver(recipient);
        sockets.send.mockResolvedValue(false);
        await service.deliver(recipient);
        const onsite = await tx
          .select()
          .from(Notification)
          .where(eq(Notification.reciever, subjectId));
        expect(onsite).toHaveLength(1);
        expect(onsite[0]).toMatchObject({ variant: "in-app", status: "sent" });
        expect(send).not.toHaveBeenCalled();

        await service.deliver({ ...recipient, messageId: randomUUID() });
        const offline = await tx
          .select()
          .from(Notification)
          .where(eq(Notification.reciever, email));
        expect(offline).toHaveLength(1);
        expect(offline[0].data).toEqual({
          url: expect.stringContaining(
            `/social/chats/${recipient.chatId}/threads/${recipient.threadId}`,
          ),
        });
        expect(send).toHaveBeenCalledWith({ id: offline[0].id });
        const noEmail = new MessageNotification(scoped as never, sockets, "");
        const waiting = { ...recipient, messageId: randomUUID() };
        await noEmail.deliver(waiting);
        const [pending] = await tx
          .select()
          .from(Notification)
          .where(eq(Notification.sourceSystemId, waiting.messageId));
        expect(pending).toMatchObject({
          variant: "in-app",
          status: "new",
          reciever: subjectId,
        });
        expect(
          await notification.notification.sendNow({ id: pending.id }),
        ).toBeNull();
        await tx
          .update(Notification)
          .set({ createdAt: new Date("2020-01-01") })
          .where(eq(Notification.id, pending.id));
        const cleanupCutoff = new Date("2021-01-01");
        expect(
          await notification.notification.repository.expiredDeliveryIds(
            cleanupCutoff,
          ),
        ).not.toContainEqual({ id: pending.id });
        sockets.send.mockResolvedValue(true);
        await noEmail.resume(randomUUID());
        await noEmail.resume(subjectId);
        await noEmail.resume(subjectId);
        const [restored] = await tx
          .select()
          .from(Notification)
          .where(eq(Notification.id, pending.id));
        expect(restored.status).toBe("sent");
        expect(
          await notification.notification.repository.expiredDeliveryIds(
            cleanupCutoff,
          ),
        ).toContainEqual({ id: pending.id });
        expect(send).toHaveBeenCalledTimes(1);
        throw rollback;
      }),
    ),
  ).rejects.toBe(rollback);
  expect(
    await db.select().from(Subject).where(eq(Subject.id, subjectId)),
  ).toHaveLength(0);
  expect(
    await db
      .select()
      .from(Notification)
      .where(eq(Notification.reciever, email)),
  ).toHaveLength(0);
});
