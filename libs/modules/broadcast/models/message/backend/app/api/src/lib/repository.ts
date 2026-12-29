import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  type SQL,
  and,
  or,
  sql,
  isNull,
  notInArray,
  asc,
  inArray,
  isNotNull,
  lte,
} from "drizzle-orm";
import {
  DatabaseRepository,
  type IReadProjection,
  type FindServiceProps,
} from "@sps/shared-backend-api";
import { Table } from "@sps/broadcast/models/message/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  protected override get readScope() {
    return isNotNull(Table.expiresAt);
  }
  async deleteExpired(limit: number, before: Date) {
    await this.trackRead();
    const expired = this.db
      .select({ id: Table.id })
      .from(Table)
      .where(lte(Table.expiresAt, before))
      .orderBy(asc(Table.expiresAt))
      .limit(limit)
      .for("update", { skipLocked: true });
    return this.db
      .delete(Table)
      .where(inArray(Table.id, expired))
      .returning({ id: Table.id });
  }

  // The internal queue sees durable payloads even when they aren't announced.
  queueProjection(alias: string) {
    return this.scopedProjection(alias, undefined, false, null, {
      id: Table.id,
      payload: Table.payload,
      expiresAt: Table.expiresAt,
    }) as unknown as IReadProjection<
      Pick<typeof Table.$inferSelect, "id" | "payload" | "expiresAt">
    >;
  }

  findFeed(props: FindServiceProps, visible: SQL) {
    // Bind this one read only. Ordinary Message CRUD still requires expiresAt.
    const feed = Object.create(this, {
      readScope: {
        value: or(this.readScope, inArray(Table.id, sql`(${visible})`)),
      },
    }) as this;
    return feed.find(props);
  }

  async insertDelivery(payload: string) {
    const [row] = await this.db
      .insert(Table)
      .values({ payload, expiresAt: null })
      .returning({ id: Table.id });
    return row.id;
  }

  // The receipt change and the payload update must commit as one SQL statement.
  async updateDeliveryPayload(change: SQL, payload?: string) {
    const [message] = await this.db.execute<{
      id: string;
      payload: string;
    }>(sql`
      WITH changed(message_id) AS (${change})
      UPDATE ${Table} SET updated_at = clock_timestamp(),
        payload = coalesce(${payload ?? null}::text, ${Table.payload})
      FROM changed WHERE ${Table.id} = changed.message_id
      RETURNING ${Table.id}, ${Table.payload}
    `);
    return message;
  }

  removeDeliveries(ids: SQL) {
    return this.db
      .delete(Table)
      .where(inArray(Table.id, sql`(${ids})`))
      .returning({ id: Table.id });
  }

  async deleteOrphanedDeliveries(linked: SQL, limit: number) {
    await this.trackRead();
    const orphans = this.db
      .select({ id: Table.id })
      .from(Table)
      .where(
        and(isNull(Table.expiresAt), notInArray(Table.id, sql`(${linked})`)),
      )
      .limit(limit)
      .for("update", { skipLocked: true });
    return this.db
      .delete(Table)
      .where(inArray(Table.id, orphans))
      .returning({ id: Table.id });
  }
}
