import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  activeRecord,
  DatabaseRepository,
  trackRepositoryRead,
} from "@sps/shared-backend-api";
import { Table } from "@sps/social/models/message/backend/repository/database";
import { and, eq, sql } from "drizzle-orm";

type Message = typeof Table.$inferSelect;

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async lockMetadata(id: string) {
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "id", method: "eq", value: id }],
    });
    const [message] = await this.db
      .select({ metadata: Table.metadata })
      .from(Table)
      .where(and(activeRecord(Table), eq(Table.id, id)))
      .for("update");
    return message?.metadata;
  }

  async updateMetadataIfCurrent(props: {
    before: Pick<
      Message,
      "id" | "metadata" | "variant" | "description" | "workReplyKey"
    >;
    namespace: string;
    value: unknown;
    description?: string;
  }) {
    const { before, namespace, value, description } = props;
    const expected = JSON.stringify(before.metadata?.[namespace] ?? null);
    const [updated] = await this.db
      .update(Table)
      .set({
        metadata: sql`jsonb_set(coalesce(${Table.metadata}, '{}'::jsonb), ARRAY[${namespace}]::text[], ${JSON.stringify(value)}::jsonb, true)`,
        description,
        updatedAt: new Date(),
      })
      .where(
        and(
          activeRecord(Table),
          eq(Table.id, before.id),
          eq(Table.variant, before.variant),
          sql`${Table.workReplyKey} is null`,
          sql`${Table.description} is not distinct from ${before.description}`,
          sql`coalesce(${Table.metadata}->${namespace}, 'null'::jsonb) = ${expected}::jsonb`,
        ),
      )
      .returning();
    return updated;
  }

  async updateWorkReplyActions(
    id: string,
    key: string,
    data: Pick<Message, "metadata"> & Partial<Pick<Message, "interaction">>,
  ) {
    const [reply] = await this.db
      .update(Table)
      .set({ ...data, updatedAt: new Date() })
      .where(
        and(
          activeRecord(Table),
          eq(Table.id, id),
          eq(Table.variant, "customer-work"),
          eq(Table.workReplyKey, key),
        ),
      )
      .returning({ id: Table.id });
    if (!reply) {
      throw new Error("Conflict error. The work reply is unavailable");
    }
  }

  async bindWorkReply(
    id: string,
    key: string,
    interaction?: (typeof Table.$inferSelect)["interaction"],
  ) {
    await this.db
      .update(Table)
      .set({ workReplyKey: key, updatedAt: new Date(), interaction })
      .where(and(activeRecord(Table), eq(Table.id, id)));
  }
}
