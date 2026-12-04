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

  async record(taskId: string, taskToStageId: string, transactionId: string) {
    const event = await createTaskStages(this.appAssembly).findById({
      id: taskToStageId,
    });
    if (event?.variant !== "history" || event.taskId !== taskId) {
      throw new Error(
        "Conflict error. The work event must belong to the funded task",
      );
    }
    return this.create({
      data: { taskToStageId, transactionId, variant: "work" },
    });
  }
}
