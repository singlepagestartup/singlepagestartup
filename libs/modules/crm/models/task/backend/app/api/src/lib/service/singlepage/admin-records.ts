import { CRUDService } from "@sps/shared-backend-api";
import type { IAdminRecord } from "@sps/crm/models/task/sdk/model";
import type { Service } from ".";

type TRecord = { [K in keyof IAdminRecord]: IAdminRecord[K] };

/** Administrative records also include tasks whose workflow links need repair. */
export class AdministrativeRecords extends CRUDService<TRecord> {
  constructor(private readonly task: Service) {
    super(task.repository);
  }

  override find(props?: Parameters<CRUDService<TRecord>["find"]>[0]) {
    return this.task.findAdminRecords(props);
  }

  override count(props?: Parameters<CRUDService<TRecord>["count"]>[0]) {
    return this.task.count(props);
  }

  override async findById({ id }: { id: string }) {
    const [record] = await this.find({
      params: {
        filters: { and: [{ column: "id", method: "eq", value: id }] },
        limit: 1,
      },
    });
    return record ?? null;
  }

  private async read(id: string) {
    const record = await this.findById({ id });
    if (!record) {
      throw new Error("Not Found error. Task does not exist");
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
