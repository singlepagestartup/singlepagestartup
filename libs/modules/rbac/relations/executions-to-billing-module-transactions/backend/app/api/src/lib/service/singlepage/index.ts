import { eq } from "drizzle-orm";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/relations/executions-to-billing-module-transactions/backend/repository/database";

@injectable()
@injectFromBase()
export class Service extends CRUDService<typeof Table.$inferSelect> {
  async hasExecutionHistory(id: string): Promise<boolean> {
    const history = this.selectProjection("execution_history", undefined, true);
    await history.track({
      and: [{ column: "executionId", method: "eq", value: id }],
    });
    const [row] = await this.readQueries
      .select({ id: history.records.id })
      .from(history.records)
      .where(eq(history.records.executionId, id))
      .limit(1);
    return Boolean(row);
  }
}
