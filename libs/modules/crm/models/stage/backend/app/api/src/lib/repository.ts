import { and, isNull } from "drizzle-orm";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { DatabaseRepository } from "@sps/shared-backend-api";
import { Table } from "@sps/crm/models/stage/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async saveFunnelStage(stage: typeof Table.$inferInsert) {
    const [saved] = await this.db
      .insert(Table)
      .values(stage)
      .onConflictDoUpdate({
        target: Table.id,
        set: { name: stage.name, configuration: stage.configuration },
        setWhere: and(isNull(Table.deletedAt), this.writeScope),
      })
      .returning({ id: Table.id });
    if (!saved) {
      throw new Error(
        "Conflict error. Restore the stage before reusing its key",
      );
    }
  }
}
