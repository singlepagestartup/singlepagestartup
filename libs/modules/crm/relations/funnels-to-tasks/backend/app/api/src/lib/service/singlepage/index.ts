import { eq } from "drizzle-orm";
import { createService as createTask } from "@sps/crm/models/task/backend/app/api/src/lib/bootstrap";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/crm/relations/funnels-to-tasks/backend/repository/database";
import type { Repository } from "../../repository";

@injectable()
@injectFromBase()
export class Service extends CRUDService<typeof Table.$inferSelect> {
  replacePrimaryFunnel(taskId: string, fromId: string, toId: string) {
    return (this.repository as Repository).replacePrimaryFunnel(
      taskId,
      fromId,
      toId,
    );
  }

  assignmentReferences(alias: string) {
    return (this.repository as Repository).assignmentReferences(alias);
  }

  protected override async beforeLifecycleChange(
    action: "delete" | "restore" | "destroy",
    record: typeof Table.$inferSelect,
  ) {
    if (record.variant === "primary") {
      throw new Error(
        "Conflict error. The executing funnel must remain attached",
      );
    }
    if (
      action === "restore" &&
      !(await (this.repository as Repository).primary(record.taskId))
    ) {
      throw new Error("Conflict error. Each task has one executing funnel");
    }
  }

  records() {
    return new CRUDService<typeof Table.$inferSelect>(
      this.repository,
    ).withAppAssembly(this.appAssembly);
  }

  protected override async insert(data: typeof Table.$inferInsert) {
    const owner = this.repository as Repository;
    return owner.transaction(async () => {
      await this.lockTask(data.taskId);
      const primary = await owner.primary(data.taskId);
      const variant = primary ? "related" : "primary";
      if (data.variant !== undefined && data.variant !== variant) {
        throw new Error("Conflict error. Each task has one executing funnel");
      }
      return super.insert({ ...data, variant });
    });
  }

  async attach(props: { data: typeof Table.$inferInsert }) {
    const owner = this.repository as Repository;
    return owner.transaction(async () => {
      await this.lockTask(props.data.taskId);
      return super.findOrCreate(props);
    });
  }

  override async create(): Promise<never> {
    throw new Error("Forbidden error. Attach the funnel through its owner");
  }
  override async findOrCreate(): Promise<never> {
    throw new Error("Forbidden error. Attach the funnel through its owner");
  }

  override async update(): Promise<never> {
    throw new Error(
      "Validation error. Remove the related funnel and attach its replacement",
    );
  }
  async lockTask(taskId: string) {
    const task = createTask(this.appAssembly).readProjection("executing_task");
    await task.track({
      and: [{ column: "id", method: "eq", value: taskId }],
    });
    const [locked] = await this.readQueries
      .select({ id: task.records.id })
      .from(task.records)
      .where(eq(task.records.id, taskId))
      .for("update");
    if (!locked) {
      throw new Error("Not Found error. Task does not exist");
    }
  }
}
