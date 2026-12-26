import { createHmac, randomUUID } from "node:crypto";
import { validate } from "uuid";
import { RBAC_SECRET_KEY } from "@sps/shared-utils";
import { createServices } from "@sps/notification/backend/app/api/src/lib/services";
import {
  configureRecordAccess,
  createAppAssembly,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
} from "@sps/shared-backend-database-config";

const sql = getPostgresClient();

function services() {
  const assembly = createAppAssembly();
  configureRecordAccess(
    {
      create: jest.fn(),
      visibility: async () => () => undefined,
    },
    assembly,
  );
  return createServices(assembly);
}

afterAll(async () => {
  await sql.end();
});

it("queues one private file per recipient and publishes the keyboard after the transaction commits", async () => {
  const writer = services();
  const reader = services();
  const messageId = randomUUID();
  const fileId = randomUUID();
  const interaction = {
    inline_keyboard: [[{ text: "Каталог", callback_data: "sf:catalog:0" }]],
  };
  const input = {
    messageId,
    destination: { provider: "telegram" as const, account: "27" },
    label: "Консультация",
    description: "Какая услуга вам нужна?",
    interaction,
    fileIds: [fileId, fileId],
  };
  const filters = {
    and: [
      { column: "notificationId", method: "eq" as const, value: messageId },
    ],
  };
  const readDelivery = async () => ({
    notification: await reader.notification.findById({ id: messageId }),
    topics: await reader.topicsToNotifications.find({ params: { filters } }),
    templates: await reader.notificationsToTemplates.find({
      params: { filters },
    }),
  });
  const dispatched: Awaited<ReturnType<typeof readDelivery>>[] = [];
  const send = jest
    .spyOn(writer.notification, "send")
    .mockImplementation(async ({ id }) => {
      if (id === messageId) {
        dispatched.push(await readDelivery());
      }
      return null;
    });
  const rollback = new Error("fixture rollback");
  try {
    await expect(
      withConsistencyTransaction(getDrizzle({}), async () => {
        expect(await writer.topic.queueConversationReply(input)).toBe(true);
        expect(
          await writer.notification.findById({ id: messageId }),
        ).toMatchObject({
          id: messageId,
          reciever: "27",
        });
        expect(dispatched).toEqual([]);
        throw rollback;
      }),
    ).rejects.toBe(rollback);
    const rolledBack = await readDelivery();
    expect(rolledBack.notification).toBeFalsy();
    expect(rolledBack.topics).toEqual([]);
    expect(rolledBack.templates).toEqual([]);
    expect(dispatched).toEqual([]);

    await withConsistencyTransaction(getDrizzle({}), async () => {
      expect(await writer.topic.queueConversationReply(input)).toBe(true);
      expect(dispatched).toEqual([]);
    });

    const signature = createHmac("sha256", RBAC_SECRET_KEY!)
      .update(JSON.stringify(["telegram-document", messageId, "27", fileId]))
      .digest("hex");
    expect(dispatched).toHaveLength(1);
    const [delivery] = dispatched;
    expect(delivery.notification).toMatchObject({
      id: messageId,
      reciever: "27",
      attachments: [
        { type: "telegram-document", url: `${fileId}.${signature}` },
      ],
      data: {
        socialModule: {
          message: {
            description: "Консультация\n\nКакая услуга вам нужна?",
            interaction,
          },
        },
      },
    });
    expect(delivery.topics).toHaveLength(1);
    expect(delivery.templates).toHaveLength(1);
    expect(
      await reader.topic.findById({ id: delivery.topics[0].topicId }),
    ).toMatchObject({
      slug: "information",
    });
    expect(
      await reader.template.findById({ id: delivery.templates[0].templateId }),
    ).toMatchObject({
      variant: "generate-telegram-social-module-message-created",
    });
  } finally {
    send.mockRestore();
    if (await writer.notification.findById({ id: messageId })) {
      await writer.notification.delete({ id: messageId });
    }
  }
});

it("keeps one linked notification and job for concurrent producers and rolls back an uncommitted delivery", async () => {
  const first = services();
  const second = services();
  const topic = await first.topic.create({
    data: { title: "Notification delivery fixture" },
  });
  const template = await first.template.create({
    data: { variant: "content-email" },
  });
  const key = randomUUID();
  const input = {
    topicId: topic.id,
    templateId: template.id,
    eventKey: key,
    notification: {
      reciever: `${key}@example.invalid`,
      title: "Receipt",
      data: { total: 15 },
    },
  };
  const ids = new Set<string>();
  const [channel] = await first.notification.modules.broadcast.channel.find({
    params: {
      filters: {
        and: [{ column: "slug", method: "eq", value: "notification-delivery" }],
      },
    },
  });
  const queue = first.notification.modules.broadcast.channel.queue;
  try {
    const [left, right] = await Promise.all([
      first.topic.createForDelivery(input),
      second.topic.createForDelivery(input),
    ]);
    ids.add(left.id);
    ids.add(right.id);
    expect(right.id).toBe(left.id);
    expect(validate(left.id)).toBe(true);
    expect(left.status).toBe("new");
    const filters = {
      and: [
        { column: "notificationId", method: "eq" as const, value: left.id },
      ],
    };
    expect(
      await first.topicsToNotifications.find({ params: { filters } }),
    ).toHaveLength(1);
    expect(
      await first.notificationsToTemplates.find({ params: { filters } }),
    ).toHaveLength(1);
    expect(await queue.states(channel.id, [left.id])).toHaveLength(1);
    await expect(
      second.topic.createForDelivery({
        ...input,
        notification: { ...input.notification, data: { total: 30 } },
      }),
    ).rejects.toThrow("different delivery terms");

    let rolledBackId = "";
    const rollback = new Error("fixture rollback");
    await expect(
      withConsistencyTransaction(getDrizzle({}), async () => {
        const saved = await first.topic.createForDelivery({
          ...input,
          eventKey: `${key}:rollback`,
        });
        rolledBackId = saved.id;
        ids.add(saved.id);
        throw rollback;
      }),
    ).rejects.toBe(rollback);
    expect(await first.notification.findById({ id: rolledBackId })).toBeFalsy();
    expect(await queue.states(channel.id, [rolledBackId])).toHaveLength(0);
  } finally {
    for (const id of ids) {
      await sql`delete from sps_bt_message where id in (select me_id from sps_bt_cs_to_ms_34z where cl_id=${channel.id} and delivery_key=${id})`;
      if (await first.notification.findById({ id })) {
        await first.notification.delete({ id });
      }
    }
    await first.topic.delete({ id: topic.id });
    await first.template.delete({ id: template.id });
  }
});
