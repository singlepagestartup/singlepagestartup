import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/crm/models/stage/backend/repository/database";
import type { Repository } from "../../repository";
import { stageSchema } from "@sps/crm/models/stage/sdk/model";

import { createService as createFunnel } from "@sps/crm/models/funnel/backend/app/api/src/lib/bootstrap";

@injectable()
@injectFromBase()
export class Service extends CRUDService<typeof Table.$inferSelect> {
  saveFunnelStage(stage: typeof Table.$inferInsert) {
    return this.repository.saveFunnelStage(stage);
  }

  stageHistoryProjection(alias: string) {
    return this.selectProjection(alias, undefined, true);
  }

  protected override async beforeLifecycleChange(
    action: "delete" | "restore" | "destroy",
    record: typeof Table.$inferSelect,
  ) {
    if (
      action !== "restore" &&
      (await createFunnel(this.appAssembly).hasStageAssignments(record.id))
    ) {
      throw new Error(
        "Conflict error. This stage belongs to a funnel or task history",
      );
    }
  }

  declare repository: Repository;

  protected override insert(data: Partial<typeof Table.$inferInsert>) {
    const { id, name, ...configuration } = stageSchema.parse({
      ...data.configuration,
      id: data.key,
      name: data.name,
    });
    return super.insert({ ...data, key: id, name, configuration });
  }

  override async update(props: {
    id: string;
    data: Partial<typeof Table.$inferSelect>;
  }) {
    const funnel = createFunnel(this.appAssembly);
    return funnel.editLinkedStage(props.id, async (linked) => {
      const existing = await this.findById({ id: props.id });
      if (!existing) {
        throw new Error("Not Found error. Stage does not exist");
      }
      if (
        linked &&
        props.data.key !== undefined &&
        existing.key !== props.data.key
      ) {
        throw new Error(
          "Conflict error. A linked stage keeps its workflow key",
        );
      }
      const { id, name, ...configuration } = stageSchema.parse({
        ...(props.data.configuration ?? existing.configuration),
        id: props.data.key ?? existing.key,
        name: props.data.name ?? existing.name,
      });
      return super.update({
        ...props,
        data: { ...props.data, key: id, name, configuration },
      });
    });
  }
}
