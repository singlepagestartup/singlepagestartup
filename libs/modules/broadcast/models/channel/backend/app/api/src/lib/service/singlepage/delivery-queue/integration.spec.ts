import { purgeChannelFixture } from "../../../../../../../../../../../../../tools/testing/channel-fixture";
import { createService as createChannel } from "../../../bootstrap";
import {
  DatabaseRepository,
  createAppAssembly,
  consistencyContext,
} from "@sps/shared-backend-api";
import { Service as LinksService } from "@sps/broadcast/relations/channels-to-messages/backend/app/api/src/lib/service";
import { serviceBootstrap as messageOwner } from "@sps/broadcast/models/message/backend/app/api/src/lib/bootstrap";
import { randomUUID } from "node:crypto";
import { getPostgresClient } from "@sps/shared-backend-database-config";
import { Repository as Links } from "@sps/broadcast/relations/channels-to-messages/backend/app/api/src/lib/repository";
import { Configuration as LinksConfiguration } from "@sps/broadcast/relations/channels-to-messages/backend/app/api/src/lib/configuration";
import { Repository as Channels } from "@sps/broadcast/models/channel/backend/app/api/src/lib/repository";
import { Configuration as ChannelsConfiguration } from "@sps/broadcast/models/channel/backend/app/api/src/lib/configuration";
import { Configuration } from "@sps/broadcast/models/message/backend/app/api/src/lib/configuration";
import { Repository } from "@sps/broadcast/models/message/backend/app/api/src/lib/repository";
import { Service } from "@sps/broadcast/models/message/backend/app/api/src/lib/service";

describe("Broadcast competing consumers", () => {
  const sql = getPostgresClient();
  const service = new Service(
    new Repository(new Configuration()),
    new DatabaseRepository(new Configuration()),
  );
  const assembly = createAppAssembly(({ overrideService }) => {
    overrideService(messageOwner, service);
  });
  const linksService = new LinksService(
    new Links(new LinksConfiguration()),
  ).withAppAssembly(assembly);
  const channel = createChannel(assembly);
  const queue = channel.queue;
  const channelId = randomUUID();
  beforeAll(async () => {
    await sql`insert into sps_bt_channel(id,slug,title,admin_title) values(${channelId},${channelId},${channelId},${channelId})`;
  });
  afterAll(async () => {
    try {
      await purgeChannelFixture(sql, channelId);
    } finally {
      await sql.end();
    }
  });

  it("routes a concurrent agent registration and broadcast to the same new channel", async () => {
    const slug = randomUUID();
    const payload = randomUUID();
    try {
      expect(await channel.findBySlug(slug)).toBeFalsy();
      const register = () =>
        channel.findOrCreateBySlug({ slug, title: "Agent operations" });
      const [first, message, second] = await Promise.all([
        register(),
        channel.pushMessage({ slug, payload }),
        register(),
      ]);
      expect(second.id).toBe(first.id);
      expect(
        await channel.find({
          params: {
            filters: { and: [{ column: "slug", method: "eq", value: slug }] },
          },
        }),
      ).toHaveLength(1);
      expect(await channel.transientChannelMessages(first.id)).toEqual([
        { id: message.id, payload },
      ]);
    } finally {
      await sql`delete from sps_bt_message where payload=${payload}`;
      await sql`delete from sps_bt_channel where slug=${slug}`;
    }
  });

  it("keeps one live registration for concurrent identical pushes and allows a new one once consumed", async () => {
    const payload = randomUUID();
    const push = () =>
      channel.pushMessage({ slug: channelId, payload, deduplicate: true });
    try {
      const registrations = await Promise.all([push(), push(), push()]);
      expect(new Set(registrations.map((item) => item.id)).size).toBe(1);
      expect(await channel.transientChannelMessages(channelId)).toEqual([
        { id: registrations[0].id, payload },
      ]);
      await service.delete({ id: registrations[0].id });
      const next = await push();
      expect(next.id).not.toBe(registrations[0].id);
      expect(await channel.transientChannelMessages(channelId)).toEqual([
        { id: next.id, payload },
      ]);
    } finally {
      await sql`delete from sps_bt_message where payload=${payload}`;
    }
  });

  it("preserves a message in other channels and removes it only with its last placement", async () => {
    const other = randomUUID();
    const payload = randomUUID();
    await sql`insert into sps_bt_channel(id,slug,title,admin_title) values(${other},${other},${other},${other})`;
    try {
      const first = await channel.pushMessage({
        slug: channelId,
        payload,
        deduplicate: false,
      });
      await expect(channel.messageDelete(other, first.id)).rejects.toThrow(
        "Not Found",
      );
      expect(await channel.transientChannelMessages(channelId)).toEqual([
        { id: first.id, payload },
      ]);
      await linksService.create({
        data: { channelId: other, messageId: first.id },
      });
      await channel.messageDelete(channelId, first.id);
      expect(await channel.transientChannelMessages(channelId)).toEqual([]);
      expect(await channel.transientChannelMessages(other)).toEqual([
        { id: first.id, payload },
      ]);
      await channel.messageDelete(other, first.id);
      expect(await channel.transientChannelMessages(other)).toEqual([]);
      expect(await service.findById({ id: first.id })).toBeFalsy();
    } finally {
      await sql`delete from sps_bt_message where payload=${payload}`;
      await sql`delete from sps_bt_channel where id=${other}`;
    }
  });

  it("publishes once, hands work to one consumer, and rejects an obsolete receipt", async () => {
    const message = {
      channelId,
      key: "process",
      payload: randomUUID(),
      announce: true,
    };
    const publications = await Promise.all(
      Array.from({ length: 8 }, () => queue.publish(message)),
    );
    expect(publications.filter(Boolean)).toHaveLength(1);
    expect(await queue.publish({ ...message, payload: "duplicate" })).toBe(
      false,
    );
    const payloads =
      await sql`select id from sps_bt_message where payload=${message.payload}`;
    expect(payloads).toHaveLength(1);
    const linked =
      await sql`select m.id from sps_bt_message m join sps_bt_cs_to_ms_34z l on l.me_id=m.id where l.cl_id=${channelId}`;
    expect(linked).toHaveLength(1);
    await expect(
      channel.messageDelete(channelId, linked[0].id),
    ).rejects.toThrow("Conflict");
    const links = new Links(new LinksConfiguration());
    const [feed] = await links.findByField("messageId", linked[0].id);
    expect(feed).toBeDefined();
    expect(feed).not.toHaveProperty("receipt");
    const context = {
      dependencies: new Map<string, string>(),
      resources: new Set<string>(),
      complete: true,
      isCovered: async () => true,
    };
    const projection = await consistencyContext.run(context, () =>
      linksService.findWithMessage(feed.id),
    );
    expect(context.complete).toBe(true);
    expect(context.resources).toEqual(
      new Set(["public.sps_bt_cs_to_ms_34z", "public.sps_bt_message"]),
    );
    expect(projection?.message.payload).toBe(message.payload);
    expect(projection?.relation).not.toHaveProperty("receipt");
    expect(projection?.relation).not.toHaveProperty("deliveryKey");
    expect(await links.deleteFirstByField("id", feed.id)).toBeUndefined();
    const props = { channelId, concurrency: 1, leaseSeconds: 60 };
    const claimed = (
      await Promise.all(Array.from({ length: 8 }, () => queue.reserve(props)))
    ).flat();
    expect(claimed).toHaveLength(1);
    const [first] = claimed;
    expect(first.payload).toBe(message.payload);
    expect(await queue.start(first)).toBe(true);
    expect(await queue.start(first)).toBe(false);
    expect(await queue.renew(first, 60)).toBe(true);
    expect(await queue.reserve(props)).toHaveLength(0);
    await sql`update sps_bt_cs_to_ms_34z set lease_until=clock_timestamp()-interval '1 second' where me_id=${first.id}`;
    const [retry] = await queue.reserve(props);
    expect(retry.id).toBe(first.id);
    expect(retry.receipt).not.toBe(first.receipt);
    expect(await queue.acknowledge(first, "stale")).toBe(false);
    expect(await queue.release(first)).toBe(false);
    expect(await queue.start(retry)).toBe(true);
    expect(await queue.acknowledge(retry, "completed")).toBe(true);
    expect(await queue.reserve(props)).toEqual([]);
    const publicFeed = () =>
      channel.findMessages({
        params: {
          filters: { and: [{ column: "id", method: "eq", value: first.id }] },
        },
      });
    const [saved] = await publicFeed();
    expect(await service.findById({ id: first.id })).toBeFalsy();
    expect(saved?.payload).toBe("completed");
    expect((await linksService.findWithMessage(feed.id))?.message.payload).toBe(
      "completed",
    );
    const readPayload = service.findPayloadById.bind(service);
    const payloadSpy = jest
      .spyOn(service, "findPayloadById")
      .mockImplementationOnce(async (props) => {
        await sql`update sps_bt_message set payload='changed during read' where id=${props.id}`;
        return readPayload(props);
      });
    try {
      expect(
        (await linksService.findWithMessage(feed.id))?.message.payload,
      ).toBe("completed");
    } finally {
      payloadSpy.mockRestore();
    }
    expect((await linksService.findWithMessage(feed.id))?.message.payload).toBe(
      "changed during read",
    );
    await sql`update sps_bt_cs_to_ms_34z set feed_visible=false where id=${feed.id}`;
    expect(await linksService.findWithMessage(feed.id)).toBeNull();
    expect(await publicFeed()).toEqual([]);
    expect(saved).not.toHaveProperty("receipt");
    await expect(service.delete({ id: first.id })).rejects.toThrow();
    expect(
      await queue.removeCompleted(channelId, new Date(Date.now() + 10_000), 1),
    ).toBe(1);
  });

  it("isolates identical keys across channels and hides unannounced work from CRUD", async () => {
    const channels = new Channels(new ChannelsConfiguration());
    const links = new Links(new LinksConfiguration());
    const other = randomUUID();
    await sql`insert into sps_bt_channel(id,slug,title,admin_title) values(${other},${other},${other},${other})`;
    try {
      for (const id of [channelId, other]) {
        expect(
          await queue.publish({ channelId: id, key: "private", payload: id }),
        ).toBe(true);
      }
      const [owner] = await queue.reserve({
        channelId: other,
        concurrency: 1,
        leaseSeconds: 60,
      });
      expect(owner.payload).toBe(other);
      expect(await queue.start({ ...owner, channelId })).toBe(false);
      expect(await links.findByField("messageId", owner.id)).toEqual([]);
      expect(
        await links.count({
          params: {
            filters: {
              and: [{ column: "messageId", method: "eq", value: owner.id }],
            },
          },
        }),
      ).toBe(0);
      expect(await service.findById({ id: owner.id })).toBeFalsy();
      const [privateLink] =
        await sql`select id from sps_bt_cs_to_ms_34z where me_id=${owner.id}`;
      expect(await linksService.findWithMessage(privateLink.id)).toBeNull();
      expect(await queue.start(owner)).toBe(true);
      expect(await queue.release(owner)).toBe(true);
      const [retry] = await queue.reserve({
        channelId: other,
        concurrency: 1,
        leaseSeconds: 60,
      });
      expect(retry.id).toBe(owner.id);
      expect(retry.receipt).not.toBe(owner.receipt);
      await channels.deleteFirstByField("id", other);
      expect(await queue.states(other, ["private"])).toEqual([]);
      expect(
        await queue.reserve({
          channelId: other,
          concurrency: 1,
          leaseSeconds: 60,
        }),
      ).toEqual([]);
      expect(await queue.start(retry)).toBe(false);
      expect(await queue.release(retry)).toBe(false);
      expect(await queue.acknowledge(retry, "stale")).toBe(false);
      expect(await queue.states(channelId, ["private"])).toHaveLength(1);
    } finally {
      await purgeChannelFixture(sql, other);
    }
  });
});
