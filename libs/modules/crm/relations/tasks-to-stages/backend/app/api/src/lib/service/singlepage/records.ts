import { CRUDService } from "@sps/shared-backend-api";
import type { IModel } from "@sps/crm/relations/tasks-to-stages/sdk/model";
import type { Service } from ".";

type TRecord = IModel & Record<string, unknown>;

export class Records extends CRUDService<TRecord> {
  constructor(private readonly events: Service) {
    super(events.repository);
  }

  override find(props?: Parameters<CRUDService<TRecord>["find"]>[0]) {
    return this.events.find(props);
  }

  override count(props?: Parameters<CRUDService<TRecord>["count"]>[0]) {
    return this.events.count(props);
  }

  override findById(input: { id: string }) {
    return this.events.findById(input);
  }

  private async read(id: string) {
    const record = await this.events.findById({ id });
    if (!record) {
      throw new Error("Not Found error. Task stage record does not exist");
    }
    return record;
  }

  override async create(props: { data: TRecord }) {
    const row = await super.create(props);
    return this.read(row.id);
  }

  override async findOrCreate(props: { data: TRecord }) {
    const result = await super.findOrCreate(props);
    const entity = await this.read(result.entity.id);
    return { ...result, entity };
  }

  override async update(props: { id: string; data: Partial<TRecord> }) {
    const row = await super.update(props);
    return row ? this.read(row.id) : null;
  }

  override async delete({ id }: { id: string }) {
    const record = await this.read(id);
    await super.delete({ id });
    return record;
  }
}
