import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/crm/relations/funnels-to-tasks/backend/repository/database";
import type { Repository } from "../../repository";

@injectable()
@injectFromBase()
export class Service extends CRUDService<typeof Table.$inferSelect> {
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

  lockTask(id: string) {
    return (this.repository as Repository).lockTask(id);
  }

  protected override async insert(data: typeof Table.$inferInsert) {
    const owner = this.repository as Repository;
    return owner.transaction(async () => {
      await owner.lockTask(data.taskId);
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
      await owner.lockTask(props.data.taskId);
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
}
