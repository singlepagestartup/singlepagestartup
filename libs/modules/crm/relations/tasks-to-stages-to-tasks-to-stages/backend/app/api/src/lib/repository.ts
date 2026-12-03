import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  DatabaseRepository,
  trackRepositoryRead,
} from "@sps/shared-backend-api";
import { Table } from "@sps/crm/relations/tasks-to-stages-to-tasks-to-stages/backend/repository/database";

import { and, eq, inArray, ne } from "drizzle-orm";
import { Table as TaskStage } from "@sps/crm/relations/tasks-to-stages/backend/repository/database";
import { Table as Stage } from "@sps/crm/models/stage/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async previousStage(taskId: string, key: string) {
    const [stage] = await this.db
      .select({ id: TaskStage.id })
      .from(TaskStage)
      .innerJoin(Stage, eq(Stage.id, TaskStage.stageId))
      .where(
        and(
          eq(TaskStage.taskId, taskId),
          ne(TaskStage.variant, "history"),
          eq(Stage.key, key),
        ),
      );
    return stage;
  }

  async validateTargets(taskId: string, ids: string[]) {
    const targets = [...new Set(ids)];
    const valid = await this.db
      .select({ id: TaskStage.id })
      .from(TaskStage)
      .where(and(eq(TaskStage.taskId, taskId), inArray(TaskStage.id, targets)));
    if (valid.length !== targets.length)
      throw new Error(
        "Conflict error. The source event must belong to this task",
      );
  }

  async targetStages(ids: string[]) {
    await trackRepositoryRead(Table, this.db);
    await trackRepositoryRead(TaskStage, this.db);
    await trackRepositoryRead(Stage, this.db);
    return this.db
      .select({
        sourceTaskToStageId: Table.sourceTaskToStageId,
        targetTaskToStageId: Table.targetTaskToStageId,
        variant: Table.variant,
        key: Stage.key,
      })
      .from(Table)
      .innerJoin(TaskStage, eq(TaskStage.id, Table.targetTaskToStageId))
      .innerJoin(Stage, eq(Stage.id, TaskStage.stageId))
      .where(inArray(Table.sourceTaskToStageId, ids));
  }
}
