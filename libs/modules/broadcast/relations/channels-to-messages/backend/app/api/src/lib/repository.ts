import "reflect-metadata";
import {
  type SQL,
  and,
  eq,
  isNotNull,
  isNull,
  gt,
  or,
  asc,
  sql,
  lte,
} from "drizzle-orm";
import { injectFromBase, injectable } from "inversify";
import {
  DatabaseRepository,
  type IReadProjection,
} from "@sps/shared-backend-api";
import { Table } from "@sps/broadcast/relations/channels-to-messages/backend/repository/database";

export interface IDeliveryOwner {
  channelId: string;
  key: string;
  receipt: string;
}

export interface IEnqueueMessage {
  channelId: string;
  key: string;
  payload: string;
  announce?: boolean;
  // For consumers comparing membership changes with the instant of publication,
  // even when an outer transaction started before those changes.
  stampPublication?: boolean;
  // Initial state when adopting an existing delivery protocol.
  previous?: {
    receipt: string;
    claimedAt: Date;
    startedAt: Date;
    leaseUntil: Date | null;
    finishedAt: Date | null;
  };
}

const deliveryState = {
  createdAt: Table.createdAt,
  key: Table.deliveryKey,
  receipt: Table.receipt,
  claimedAt: Table.claimedAt,
  startedAt: Table.startedAt,
  leaseUntil: Table.leaseUntil,
  finishedAt: Table.finishedAt,
};

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async lockMessageLinks(messageId: string) {
    await this.trackRead({
      and: [{ column: "messageId", method: "eq", value: messageId }],
    });
    return this.db
      .select({
        id: Table.id,
        channelId: Table.channelId,
        feedVisible: Table.feedVisible,
        deliveryKey: Table.deliveryKey,
      })
      .from(Table)
      .where(and(eq(Table.messageId, messageId), isNull(Table.deletedAt)))
      .for("update");
  }

  feedProjection(alias: string) {
    return this.scopedProjection(
      alias,
      and(isNotNull(Table.deliveryKey), eq(Table.feedVisible, true)),
      false,
      this.readScope,
      {
        channelId: Table.channelId,
        messageId: Table.messageId,
      },
    ) as unknown as IReadProjection<{ channelId: string; messageId: string }>;
  }

  deliveryProjection(alias: string) {
    // Queue signals can be hidden from the feed. Keep receipts and leases private.
    return this.scopedProjection(
      alias,
      isNotNull(Table.deliveryKey),
      false,
      null,
      {
        channelId: Table.channelId,
        deliveryKey: Table.deliveryKey,
        createdAt: Table.createdAt,
        finishedAt: Table.finishedAt,
      },
    ) as unknown as IReadProjection<
      Pick<
        typeof Table.$inferSelect,
        "channelId" | "deliveryKey" | "createdAt" | "finishedAt"
      >
    >;
  }

  protected override get readScope() {
    return eq(Table.feedVisible, true);
  }

  protected override get writeScope() {
    return isNull(Table.deliveryKey);
  }

  // Feed visibility is unrelated to queue management. Only the orphan sweep and
  // duplicate guard need the historical keys of soft-deleted links.
  queueProjection(alias: string) {
    return this.scopedProjection(
      alias,
      undefined,
      false,
      null,
    ) as unknown as IReadProjection<typeof Table.$inferSelect>;
  }

  retainedDeliveries() {
    return this.scopedProjection(
      "retained_links",
      isNotNull(Table.deliveryKey),
      true,
      null,
      {
        messageId: Table.messageId,
      },
    ) as unknown as IReadProjection<{ messageId: string }>;
  }

  async holdsDeliveryKey(channelId: string, key: string) {
    await this.trackRead({
      and: [{ column: "channelId", method: "eq", value: channelId }],
    });
    const rows = await this.db
      .select({ id: Table.id })
      .from(Table)
      .where(and(eq(Table.channelId, channelId), eq(Table.deliveryKey, key)))
      .limit(1);
    return rows.length > 0;
  }
  async insertDelivery(input: IEnqueueMessage, messageId: string) {
    const [link] = await this.db
      .insert(Table)
      .values({
        channelId: input.channelId,
        messageId: messageId,
        deliveryKey: input.key,
        feedVisible: input.announce ?? false,
        ...(input.stampPublication && {
          createdAt: sql`clock_timestamp()`,
          updatedAt: sql`clock_timestamp()`,
        }),
        ...input.previous,
      })
      .onConflictDoNothing({
        target: [Table.channelId, Table.deliveryKey],
        where: isNotNull(Table.deliveryKey),
      })
      .returning({ id: Table.id });

    return Boolean(link);
  }

  async activeDeliveryCount(scope: SQL, channelId: string, now: Date) {
    await this.trackRead({
      and: [{ column: "channelId", method: "eq", value: channelId }],
    });
    return this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(Table)
      .where(
        and(
          scope,
          isNotNull(Table.deliveryKey),
          isNull(Table.finishedAt),
          gt(Table.leaseUntil, now),
        ),
      );
  }

  async nextDeliveryDelay(scope: SQL, channelId: string, concurrency: number) {
    await this.trackRead({
      and: [{ column: "channelId", method: "eq", value: channelId }],
    });
    // One channel only. Parked, completed and public feed rows never enter the worker.
    return this.db
      .select({
        delay: sql<number | null>`case
        when count(*) = 0 then null
        when count(*) filter (where ${Table.leaseUntil} > now()) < ${concurrency}
          and bool_or(${Table.leaseUntil} is null or ${Table.leaseUntil} <= now()) then 0
        else greatest(0, ceil(extract(epoch from (min(${Table.leaseUntil}) filter (where ${Table.leaseUntil} > now()) - now())) * 1000))
      end`,
      })
      .from(Table)
      .where(
        and(scope, isNotNull(Table.deliveryKey), isNull(Table.finishedAt)),
      );
  }

  async readyDeliveries(
    scope: SQL,
    channelId: string,
    now: Date,
    limit: number,
    orderByLastAttempt = false,
  ) {
    await this.trackRead({
      and: [{ column: "channelId", method: "eq", value: channelId }],
    });
    const order = orderByLastAttempt
      ? sql`coalesce(${Table.claimedAt}, ${Table.createdAt})`
      : Table.createdAt;
    return this.db
      .select(deliveryState)
      .from(Table)
      .where(
        and(
          scope,
          isNotNull(Table.deliveryKey),
          isNull(Table.finishedAt),
          or(isNull(Table.leaseUntil), lte(Table.leaseUntil, now)),
        ),
      )
      .orderBy(asc(order), asc(Table.messageId))
      .limit(limit);
  }

  reserveDelivery(
    scope: SQL,
    owner: IDeliveryOwner,
    previous: string | null,
    now: Date,
    leaseUntil: Date,
  ) {
    const claim = this.db
      .update(Table)
      .set({
        receipt: owner.receipt,
        claimedAt: now,
        startedAt: null,
        leaseUntil,
        finishedAt: null,
        updatedAt: now,
      })
      .where(
        and(
          scope,
          eq(Table.deliveryKey, owner.key),
          previous === null
            ? isNull(Table.receipt)
            : eq(Table.receipt, previous),
          or(isNull(Table.leaseUntil), lte(Table.leaseUntil, now)),
        ),
      )
      .returning({ messageId: Table.messageId });
    return claim.getSQL();
  }

  private activeOwner(scope: SQL, owner: IDeliveryOwner) {
    return and(
      scope,
      eq(Table.deliveryKey, owner.key),
      eq(Table.receipt, owner.receipt),
      isNull(Table.finishedAt),
      gt(Table.leaseUntil, sql`clock_timestamp()`),
    );
  }

  waitForUpdate(scope: SQL, owner: IDeliveryOwner) {
    const now = sql`clock_timestamp()`;
    return this.db
      .update(Table)
      .set({
        startedAt: null,
        finishedAt: now,
        leaseUntil: null,
        updatedAt: now,
      })
      .where(and(this.activeOwner(scope, owner), isNotNull(Table.startedAt)))
      .returning({ id: Table.id });
  }

  resumeUnstarted(scope: SQL, key: string) {
    return this.db
      .update(Table)
      .set({ finishedAt: null, updatedAt: sql`clock_timestamp()` })
      .where(
        and(
          scope,
          eq(Table.deliveryKey, key),
          isNull(Table.startedAt),
          isNotNull(Table.finishedAt),
        ),
      )
      .returning({ id: Table.id });
  }

  startDelivery(scope: SQL, owner: IDeliveryOwner) {
    return this.db
      .update(Table)
      .set({ startedAt: sql`clock_timestamp()` })
      .where(and(this.activeOwner(scope, owner), isNull(Table.startedAt)))
      .returning({ id: Table.id });
  }

  renewDelivery(scope: SQL, owner: IDeliveryOwner, seconds: number) {
    return this.db
      .update(Table)
      .set({
        leaseUntil: sql`clock_timestamp() + make_interval(secs => ${seconds}::int)`,
      })
      .where(and(this.activeOwner(scope, owner), isNotNull(Table.startedAt)))
      .returning({ id: Table.id });
  }

  acknowledgeDelivery(scope: SQL, owner: IDeliveryOwner, pendingOnly = false) {
    const now = sql`clock_timestamp()`;
    const completed = this.db
      .update(Table)
      .set({ leaseUntil: null, finishedAt: now, updatedAt: now })
      .where(
        and(
          this.activeOwner(scope, owner),
          pendingOnly ? isNull(Table.startedAt) : isNotNull(Table.startedAt),
        ),
      )
      .returning({ messageId: Table.messageId });
    return completed.getSQL();
  }

  checkpointDelivery(scope: SQL, owner: IDeliveryOwner) {
    const active = this.db
      .update(Table)
      .set({ updatedAt: sql`clock_timestamp()` })
      .where(and(this.activeOwner(scope, owner), isNotNull(Table.startedAt)))
      .returning({ messageId: Table.messageId });
    return active.getSQL();
  }

  releaseDelivery(scope: SQL, owner: IDeliveryOwner) {
    const released = this.db
      .update(Table)
      .set({
        receipt: null,
        claimedAt: null,
        startedAt: null,
        leaseUntil: null,
        updatedAt: sql`clock_timestamp()`,
      })
      .where(this.activeOwner(scope, owner))
      .returning({ messageId: Table.messageId });
    return released.getSQL();
  }

  async removeCompleted(
    scope: SQL,
    channelId: string,
    before: Date,
    limit: number,
  ) {
    await this.trackRead({
      and: [{ column: "channelId", method: "eq", value: channelId }],
    });
    const completed = this.db
      .select({ id: Table.messageId })
      .from(Table)
      .where(
        and(scope, isNotNull(Table.deliveryKey), lte(Table.finishedAt, before)),
      )
      .orderBy(asc(Table.finishedAt), asc(Table.messageId))
      .limit(limit)
      .for("update", { skipLocked: true });
    return completed.getSQL();
  }

  async ownsDelivery(scope: SQL, owner: IDeliveryOwner) {
    await this.trackRead({
      and: [{ column: "channelId", method: "eq", value: owner.channelId }],
    });
    return this.db
      .select({ id: Table.id })
      .from(Table)
      .where(this.activeOwner(scope, owner))
      .limit(1);
  }

  async removeExpiredDeliveries(
    scope: SQL,
    channelId: string,
    before: Date,
    limit: number,
  ) {
    await this.trackRead({
      and: [{ column: "channelId", method: "eq", value: channelId }],
    });
    const expired = this.db
      .select({ id: Table.messageId })
      .from(Table)
      .where(
        and(
          scope,
          isNotNull(Table.deliveryKey),
          lte(Table.createdAt, before),
          or(
            isNull(Table.leaseUntil),
            lte(Table.leaseUntil, sql`clock_timestamp()`),
          ),
        ),
      )
      .orderBy(asc(Table.createdAt), asc(Table.messageId))
      .limit(limit)
      .for("update", { skipLocked: true });
    return expired.getSQL();
  }
}
