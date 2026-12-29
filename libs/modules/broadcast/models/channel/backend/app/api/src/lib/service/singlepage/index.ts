import { createModule } from "../module";
import { createModules } from "@sps/broadcast/backend/app/api/src/lib/modules";
import { Service as DeliveryQueue } from "../startup/delivery-queue";
import { and, eq, gt, inArray, isNotNull, sql } from "drizzle-orm";
import type { IEnqueueMessage } from "@sps/broadcast/relations/channels-to-messages/backend/app/api/src/lib/service";
import "reflect-metadata";
import { inject, injectable } from "inversify";
import {
  CRUDService,
  DI,
  type FindServiceProps,
} from "@sps/shared-backend-api";
import { Table } from "@sps/broadcast/models/channel/backend/repository/database";
import { Repository } from "../../repository";

@injectable()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  get module() {
    return this.appAssembly.getOrCreate(createModule);
  }

  get queue(): DeliveryQueue {
    return new DeliveryQueue(this);
  }

  declare repository: Repository;

  async findBySlug(slug: string) {
    const channels = await this.find({
      params: {
        filters: {
          and: [{ column: "slug", method: "eq", value: slug }],
        },
        limit: 1,
      },
    });
    return channels.at(0);
  }

  findOrCreateBySlug(data: { slug: string; title: string }) {
    return this.repository.withPushLock(data.slug, () =>
      this.findOrCreateUnderPushLock(data),
    );
  }

  private async findOrCreateUnderPushLock(data: {
    slug: string;
    title: string;
  }) {
    const channel = await this.findBySlug(data.slug);
    return channel ?? this.create({ data });
  }

  pushMessage(data: {
    slug: string;
    payload: string;
    deduplicate?: boolean;
    [key: string]: unknown;
  }) {
    const { deduplicate, ...message } = data;
    return this.repository.withPushLock(data.slug, async () => {
      const channel = await this.findOrCreateUnderPushLock({
        title: data.slug,
        slug: data.slug,
      });
      if (deduplicate === true) {
        const link = await this.liveRegistration(channel.id, data.payload);
        if (link) {
          const message = await this.module.message.findById(link);
          if (message) return message;
        }
      }
      const created = await this.module.message.create({ data: message });
      await this.module.channelsToMessages.create({
        data: { channelId: channel.id, messageId: created.id },
      });
      return created;
    });
  }

  constructor(@inject(DI.IRepository) repository: Repository) {
    super(repository);
  }

  async messageDelete(channelId: string, messageId: string) {
    return this.repository.inTransaction(async () => {
      const missing = "Not Found error. Message not found in this channel.";
      const channel = await this.repository.lockRecord(channelId);
      if (!channel) throw new Error(missing);

      const { message, channelsToMessages } = this.module;
      // Linked writes take KEY SHARE on the endpoints. Lock the message before
      // checking whether this is its last channel.
      const current = await message.lockOrdinaryMessage(messageId);
      const links = await channelsToMessages.lockMessageLinks(messageId);
      const selected = links.filter(
        (link) => link.channelId === channelId && link.feedVisible,
      );
      if (!selected.length) throw new Error(missing);
      await message.requireOrdinaryMessage(messageId);
      if (!current) throw new Error(missing);
      if (selected.some((link) => link.deliveryKey !== null)) {
        throw new Error(
          "Conflict error. Use the delivery queue to modify a durable message",
        );
      }
      for (const link of selected) {
        await channelsToMessages.delete({ id: link.id });
      }
      if (links.length === selected.length) {
        await message.delete({ id: messageId });
      }
      return { ok: true as const };
    });
  }

  async findMessages(props: FindServiceProps) {
    const channels = this.readProjection("feed_channels");
    const links = this.module.channelsToMessages.feedProjection("feed_links");
    const filter = props.params?.filters?.and?.find(
      (f) => f.column === "id" && f.method === "eq",
    );
    await channels.track();
    await links.track(
      filter ? { and: [{ ...filter, column: "messageId" }] } : undefined,
    );
    const link = links.records;
    const messages = this.module.message.queueProjection("feed_payloads");
    await messages.track(filter ? { and: [filter] } : undefined);
    const visible = this.readQueries
      .select({ id: link.messageId })
      .from(link)
      .innerJoin(channels.records, eq(channels.records.id, link.channelId))
      .innerJoin(messages.records, eq(messages.records.id, link.messageId));
    return this.module.message.findFeed(props, visible.getSQL());
  }

  async deleteExpired() {
    await this.module.message.deleteExpired();
    const retained = this.module.channelsToMessages.retainedDeliveries();
    await retained.track();
    const owners = this.readQueries
      .select({ id: retained.records.messageId })
      .from(retained.records)
      .where(isNotNull(retained.records.messageId));
    let removed;
    do {
      removed = await this.module.message.deleteOrphanedDeliveries(
        owners.getSQL(),
        100,
      );
    } while (removed.length === 100);
  }

  publishDelivery(input: IEnqueueMessage) {
    return this.repository.withPublicationLock(input.channelId, async () => {
      const { channelsToMessages, message } = this.module;
      if (await channelsToMessages.holdsDeliveryKey(input.channelId, input.key))
        return false;
      const messageId = await message.createDeliveryPayload(input.payload);
      return channelsToMessages.linkDelivery(input, messageId);
    });
  }

  withDeliveryQueue<T>(channelId: string, run: (now: Date) => Promise<T>) {
    return this.repository.withDeliveryQueue(channelId, run);
  }

  private async channelMessages(channelId: string) {
    const channels = this.readProjection("delivery_channels");
    const messages = this.module.message.queueProjection("delivery_payloads");
    const links =
      this.module.channelsToMessages.queueProjection("delivery_links");
    await channels.track({
      and: [{ column: "id", method: "eq", value: channelId }],
    });
    await messages.track();
    await links.track({
      and: [{ column: "channelId", method: "eq", value: channelId }],
    });
    return {
      link: links.records,
      message: messages.records,
      channel: channels.records,
    };
  }
  async liveRegistration(channelId: string, payload: string) {
    const { link, message, channel } = await this.channelMessages(channelId);
    const [row] = await this.readQueries
      .select({ id: message.id })
      .from(link)
      .innerJoin(message, eq(message.id, link.messageId))
      .innerJoin(channel, eq(channel.id, link.channelId))
      .where(
        and(
          eq(link.channelId, channelId),
          eq(message.payload, payload),
          gt(message.expiresAt, new Date()),
        ),
      )
      .limit(1);
    return row;
  }

  async transientChannelMessages(channelId: string) {
    const { link, message, channel } = await this.channelMessages(channelId);
    return this.readQueries
      .select({ id: message.id, payload: message.payload })
      .from(link)
      .innerJoin(message, eq(message.id, link.messageId))
      .innerJoin(channel, eq(channel.id, link.channelId))
      .where(and(eq(link.channelId, channelId), isNotNull(message.expiresAt)));
  }

  async deliveryStates(channelId: string, keys: string[]) {
    if (!keys.length) {
      return [];
    }
    const { link, message, channel } = await this.channelMessages(channelId);
    return this.readQueries
      .select({
        createdAt: link.createdAt,
        key: link.deliveryKey,
        receipt: link.receipt,
        claimedAt: link.claimedAt,
        startedAt: link.startedAt,
        leaseUntil: link.leaseUntil,
        finishedAt: link.finishedAt,

        createdAtExact: sql<string>`${link.createdAt}::text`,
        payload: message.payload,
      })
      .from(link)
      .innerJoin(message, eq(message.id, link.messageId))
      .innerJoin(channel, eq(channel.id, link.channelId))
      .where(
        and(eq(link.channelId, channelId), inArray(link.deliveryKey, keys)),
      );
  }
}
