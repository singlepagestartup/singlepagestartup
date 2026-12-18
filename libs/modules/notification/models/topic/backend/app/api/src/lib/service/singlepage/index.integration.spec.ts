import { randomUUID } from "node:crypto";
import { validate } from "uuid";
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
      remove: jest.fn(),
      visibility: async () => () => undefined,
    },
    assembly,
  );
  return createServices(assembly);
}

afterAll(async () => {
  await sql.end();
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
