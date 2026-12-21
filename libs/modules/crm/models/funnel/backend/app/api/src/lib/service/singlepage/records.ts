import { isDeepStrictEqual } from "node:util";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/crm/models/funnel/backend/repository/database";
import {
  linearFunnelDefinition,
  saveFunnelSchema,
} from "@sps/crm/models/funnel/sdk/model";
import type { Repository } from "../../repository";
import type { Service } from ".";

type TRecord = typeof Table.$inferSelect;

export class Records extends CRUDService<TRecord> {
  constructor(private readonly funnel: Service) {
    super(funnel.repository);
  }

  override find(props?: Parameters<CRUDService<TRecord>["find"]>[0]) {
    return this.funnel.find(props);
  }

  override count(props?: Parameters<CRUDService<TRecord>["count"]>[0]) {
    return this.funnel.count(props);
  }

  override findById(input: { id: string }) {
    return this.funnel.findById(input);
  }

  private creation(data: unknown) {
    const configuration = saveFunnelSchema.parse(data);
    if (
      configuration.funnelId ||
      configuration.expectedRevision !== undefined
    ) {
      throw new Error("Validation error. A new funnel has no ID or revision");
    }
    if (configuration.kind === "individual-service") {
      configuration.definition = linearFunnelDefinition(
        configuration.definition,
      );
    }
    return configuration;
  }

  override async create(props: { data: unknown }) {
    return this.funnel.save(this.creation(props.data));
  }

  override async findOrCreate(props: { data: unknown }) {
    const configuration = this.creation(props.data);
    const rows = await this.funnel.find({
      params: {
        filters: {
          and: [
            { column: "name", method: "eq", value: configuration.name },
            { column: "kind", method: "eq", value: configuration.kind },
          ],
        },
      },
    });
    const existing = rows.find(
      (row) =>
        isDeepStrictEqual(row.definition, configuration.definition) &&
        isDeepStrictEqual(row.bindings, configuration.bindings),
    );
    if (existing) {
      return { entity: existing, statusCode: 200 as const };
    }
    const entity = await this.funnel.save(configuration);
    return { entity, statusCode: 201 as const };
  }

  override async update(props: { id: string; data: Partial<TRecord> }) {
    const current = await this.funnel.get(props.id);
    const configuration = saveFunnelSchema.parse({
      name: props.data.name ?? current.name,
      kind: props.data.kind ?? current.kind,
      definition: props.data.definition ?? current.definition,
      bindings: props.data.bindings ?? current.bindings,
      funnelId: props.id,
      expectedRevision: props.data.revision ?? current.revision,
    });
    return this.funnel.save(configuration);
  }

  override async delete({ id }: { id: string }) {
    const repository = this.repository as Repository;
    return repository.transaction(async () => {
      await this.funnel.lock(id, "update");
      const current = await this.funnel.get(id);
      await repository.deleteStageLinks(id);
      await super.delete({ id });
      return current;
    });
  }
}
