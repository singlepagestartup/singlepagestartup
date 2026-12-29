import { and, eq, inArray } from "drizzle-orm";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  activeRecord,
  DatabaseRepository,
  type IReadProjection,
} from "@sps/shared-backend-api";
import { Table } from "@sps/crm/relations/funnels-to-stages/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async unlinkStages(ids: string[]) {
    if (ids.length)
      await this.db
        .delete(Table)
        .where(and(inArray(Table.id, ids), this.writeScope));
  }

  async repositionStage(id: string, stageId: string, position: number) {
    await this.db
      .update(Table)
      .set({ stageId, position })
      .where(and(activeRecord(Table), eq(Table.id, id), this.writeScope));
  }

  async linkStages(links: (typeof Table.$inferInsert)[]) {
    if (links.length) await this.db.insert(Table).values(links);
  }

  assignmentReferences(alias: string) {
    return this.scopedProjection(
      alias,
      undefined,
      true,
      null,
    ) as unknown as IReadProjection<typeof Table.$inferSelect>;
  }
}
