import { createService as createTaskStages } from "@sps/crm/relations/tasks-to-stages/backend/app/api/src/lib/bootstrap";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/crm/relations/tasks-to-stages-to-billing-module-transactions/backend/repository/database";

@injectable()
@injectFromBase()
export class Service extends CRUDService<typeof Table.$inferSelect> {
  async recordBudgetStage(taskId: string, key: string, transactionId: string) {
    const stage = await createTaskStages(this.appAssembly).stateForTask(
      taskId,
      key,
    );
    if (!stage) {
      throw new Error(
        "Conflict error. The budget stage must belong to the funded task",
      );
    }
    return this.create({
      data: { taskToStageId: stage.id, transactionId, variant: "budget-stage" },
    });
  }

  async record(input: {
    taskId: string;
    transactionId: string;
    eventId?: string;
    budget?: string;
    runBudget?: string;
  }) {
    const { taskId, transactionId, eventId, budget, runBudget } = input;
    const originFilter = eventId
      ? { column: "id", method: "eq" as const, value: eventId }
      : { column: "kind", method: "eq" as const, value: "opened" };
    const [origin] = await createTaskStages(this.appAssembly).find({
      params: {
        filters: {
          and: [
            { column: "taskId", method: "eq", value: taskId },
            { column: "variant", method: "eq", value: "history" },
            originFilter,
          ],
        },
        limit: 1,
      },
    });
    if (!origin) {
      throw new Error(
        "Conflict error. The work event must belong to the funded task",
      );
    }
    return this.create({
      data: {
        taskToStageId: origin.id,
        transactionId,
        variant: eventId ? "work" : "task-scope",
        budget,
        runBudget,
      },
    });
  }
}
