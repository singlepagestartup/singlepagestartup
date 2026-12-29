import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { and, eq, ne, sql } from "drizzle-orm";
import { activeRecord, DatabaseRepository } from "@sps/shared-backend-api";
import { Table } from "@sps/social/models/action/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  protected override get writeScope() {
    return ne(Table.variant, "chat-button");
  }

  async acknowledgeChatButton(id: string) {
    const [row] = await this.db
      .update(Table)
      .set({
        payload: sql`jsonb_set(${Table.payload}, '{acknowledged}', 'true'::jsonb)`,
      })
      .where(
        and(
          activeRecord(Table),
          eq(Table.id, id),
          eq(Table.variant, "chat-button"),
        ),
      )
      .returning({ id: Table.id });
    if (!row)
      throw new Error(
        "Not Found error. This conversation button is unavailable",
      );
  }

  async insertIdentified(
    id: string,
    variant: string,
    payload: Record<string, unknown>,
  ) {
    const [action] = await this.db
      .insert(Table)
      .values({ id, variant, payload })
      .returning();
    return action;
  }
}
