import { createModule } from "../module";
import type {
  Repository,
  IDeliveryOwner,
  IEnqueueMessage,
} from "../../repository";
import { Table } from "@sps/broadcast/relations/channels-to-messages/backend/repository/database";
import {
  activeRecord,
  type IReadProjection,
  CRUDService,
  withConsistencySnapshot,
} from "@sps/shared-backend-api";
import { and, eq, exists } from "drizzle-orm";

import { createModules } from "@sps/broadcast/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import type { ISelectSchema } from "@sps/broadcast/relations/channels-to-messages/backend/repository/database";

@injectable()
@injectFromBase()
export class Service extends CRUDService<ISelectSchema> {
  declare repository: Repository;

  queueProjection(alias: string) {
    return this.repository.queueProjection(alias);
  }

  retainedDeliveries() {
    return this.repository.retainedDeliveries();
  }

  holdsDeliveryKey(channelId: string, key: string) {
    return this.repository.holdsDeliveryKey(channelId, key);
  }

  linkDelivery(input: IEnqueueMessage, messageId: string) {
    return this.repository.insertDelivery(input, messageId);
  }

  private async queueScope(
    channelId: string,
    channels: IReadProjection<{ id: string }>,
  ) {
    const payloads = this.module.message.queueProjection("live_payloads");
    await channels.track({
      and: [{ column: "id", method: "eq", value: channelId }],
    });
    await payloads.track();
    const channel = this.readQueries
      .select({ id: channels.records.id })
      .from(channels.records)
      .where(eq(channels.records.id, channelId));
    const message = this.readQueries
      .select({ id: payloads.records.id })
      .from(payloads.records)
      .where(eq(payloads.records.id, Table.messageId));
    return and(
      activeRecord(Table),
      eq(Table.channelId, channelId),
      exists(channel),
      exists(message),
    )!;
  }

  async activeDeliveryCount(
    channels: IReadProjection<{ id: string }>,
    channelId: string,
    now: Date,
  ) {
    const [row] = await this.repository.activeDeliveryCount(
      await this.queueScope(channelId, channels),
      channelId,
      now,
    );
    return row.count;
  }
  async nextDeliveryDelay(
    channels: IReadProjection<{ id: string }>,
    channelId: string,
    concurrency: number,
  ) {
    const [row] = await this.repository.nextDeliveryDelay(
      await this.queueScope(channelId, channels),
      channelId,
      concurrency,
    );
    return row.delay == null ? undefined : Number(row.delay);
  }
  async readyDeliveries(
    channels: IReadProjection<{ id: string }>,
    channelId: string,
    now: Date,
    limit: number,
    orderByLastAttempt = false,
  ) {
    return this.repository.readyDeliveries(
      await this.queueScope(channelId, channels),
      channelId,
      now,
      limit,
      orderByLastAttempt,
    );
  }
  async reserveDelivery(
    channels: IReadProjection<{ id: string }>,
    owner: IDeliveryOwner,
    previous: string | null,
    now: Date,
    leaseUntil: Date,
    payload?: string,
  ) {
    const claim = this.repository.reserveDelivery(
      await this.queueScope(owner.channelId, channels),
      owner,
      previous,
      now,
      leaseUntil,
    );
    return this.module.message.applyDeliveryReceipt(claim, payload);
  }
  async acknowledgeDelivery(
    channels: IReadProjection<{ id: string }>,
    owner: IDeliveryOwner,
    payload?: string,
    pendingOnly = false,
  ) {
    const change = this.repository.acknowledgeDelivery(
      await this.queueScope(owner.channelId, channels),
      owner,
      pendingOnly,
    );
    return Boolean(
      await this.module.message.applyDeliveryReceipt(change, payload),
    );
  }
  async checkpointDelivery(
    channels: IReadProjection<{ id: string }>,
    owner: IDeliveryOwner,
    payload: string,
  ) {
    const change = this.repository.checkpointDelivery(
      await this.queueScope(owner.channelId, channels),
      owner,
    );
    return Boolean(
      await this.module.message.applyDeliveryReceipt(change, payload),
    );
  }
  async releaseDelivery(
    channels: IReadProjection<{ id: string }>,
    owner: IDeliveryOwner,
  ) {
    const change = this.repository.releaseDelivery(
      await this.queueScope(owner.channelId, channels),
      owner,
    );
    return Boolean(await this.module.message.applyDeliveryReceipt(change));
  }
  async resumeUnstarted(
    channels: IReadProjection<{ id: string }>,
    channelId: string,
    key: string,
  ) {
    const rows = await this.repository.resumeUnstarted(
      await this.queueScope(channelId, channels),
      key,
    );
    return rows.length > 0;
  }
  async startDelivery(
    channels: IReadProjection<{ id: string }>,
    owner: IDeliveryOwner,
  ) {
    const rows = await this.repository.startDelivery(
      await this.queueScope(owner.channelId, channels),
      owner,
    );
    return rows.length > 0;
  }
  async renewDelivery(
    channels: IReadProjection<{ id: string }>,
    owner: IDeliveryOwner,
    seconds: number,
  ) {
    const rows = await this.repository.renewDelivery(
      await this.queueScope(owner.channelId, channels),
      owner,
      seconds,
    );
    return rows.length > 0;
  }
  async waitForUpdate(
    channels: IReadProjection<{ id: string }>,
    owner: IDeliveryOwner,
  ) {
    const rows = await this.repository.waitForUpdate(
      await this.queueScope(owner.channelId, channels),
      owner,
    );
    return rows.length > 0;
  }
  async ownsDelivery(
    channels: IReadProjection<{ id: string }>,
    owner: IDeliveryOwner,
  ) {
    const rows = await this.repository.ownsDelivery(
      await this.queueScope(owner.channelId, channels),
      owner,
    );
    return rows.length > 0;
  }
  async removeCompleted(
    channels: IReadProjection<{ id: string }>,
    channelId: string,
    before: Date,
    limit: number,
  ) {
    const ids = await this.repository.removeCompleted(
      await this.queueScope(channelId, channels),
      channelId,
      before,
      limit,
    );
    return this.module.message.removeDeliveries(ids);
  }
  async removeExpiredDeliveries(
    channels: IReadProjection<{ id: string }>,
    channelId: string,
    before: Date,
    limit: number,
  ) {
    const ids = await this.repository.removeExpiredDeliveries(
      await this.queueScope(channelId, channels),
      channelId,
      before,
      limit,
    );
    return this.module.message.removeDeliveries(ids);
  }

  lockMessageLinks(messageId: string) {
    return this.repository.lockMessageLinks(messageId);
  }

  feedProjection(alias: string) {
    return this.repository.feedProjection(alias);
  }

  deliveryProjection(alias: string) {
    return this.repository.deliveryProjection(alias);
  }

  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  get module() {
    return this.appAssembly.getOrCreate(createModule);
  }

  findWithMessage(id: string) {
    return withConsistencySnapshot(async () => {
      const relation = await this.findById({ id });
      if (!relation) {
        return null;
      }

      const message = await this.module.message.findPayloadById({
        id: relation.messageId,
      });
      if (!message) {
        return null;
      }

      return { relation, message };
    });
  }
}
