import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/crm/models/stage/backend/repository/database";
import { stageSchema } from "@sps/crm/models/stage/sdk/model";

import { createService as createFunnel } from "@sps/crm/models/funnel/backend/app/api/src/lib/bootstrap";

type TStage = typeof Table.$inferSelect;

function projectStage(stage: TStage): TStage {
  const { id, name, ...configuration } = stageSchema.parse({
    ...stage.configuration,
    id: stage.key,
    name: stage.name,
  });
  return { ...stage, key: id, name, configuration };
}

@injectable()
@injectFromBase()
export class Service extends CRUDService<typeof Table.$inferSelect> {
  override async find(props?: Parameters<CRUDService<TStage>["find"]>[0]) {
    const rows = await super.find(props);
    return rows.map(projectStage);
  }

  override async findById(props: { id: string }) {
    const row = await super.findById(props);
    return row ? projectStage(row) : null;
  }

  override async create(props: { data: Partial<typeof Table.$inferInsert> }) {
    const { id, name, ...configuration } = stageSchema.parse({
      ...props.data.configuration,
      id: props.data.key,
      name: props.data.name,
    });
    return super.create({
      ...props,
      data: { ...props.data, key: id, name, configuration },
    });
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
