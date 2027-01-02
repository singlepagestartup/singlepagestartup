import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  activeRecord,
  DatabaseRepository,
  trackRepositoryRead,
} from "@sps/shared-backend-api";
import { Table } from "@sps/blog/models/article/backend/repository/database";
import { and, eq, sql } from "drizzle-orm";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async findPublicationRequest(requestId: string) {
    await trackRepositoryRead(Table, this.db);
    const [row] = await this.db
      .select({ id: Table.id })
      .from(Table)
      .where(
        and(
          activeRecord(Table),
          sql`${Table.metadata}->>'publicationRequestId' = ${requestId}`,
        ),
      )
      .limit(1);
    return row;
  }

  async lockForWrite(id: string) {
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "id", method: "eq", value: id }],
    });
    await this.db
      .select({ id: Table.id })
      .from(Table)
      .where(and(activeRecord(Table), eq(Table.id, id)))
      .for("update");
  }
}
