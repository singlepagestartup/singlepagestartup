import { CRUDService } from "@sps/shared-backend-api";
import type { Table } from "@sps/rbac/relations/subjects-to-billing-module-transactions/backend/repository/database";
import type { Service } from ".";

type TRecord = typeof Table.$inferSelect;

export class Records extends CRUDService<TRecord> {
  constructor(private readonly relation: Service) {
    super(relation.repository);
  }

  override find(props?: Parameters<Service["find"]>[0]) {
    return this.relation.find(props);
  }

  override count(props?: Parameters<Service["count"]>[0]) {
    return this.relation.count(props);
  }

  override findById(props: { id: string }) {
    return this.relation.findById(props);
  }

  private async project(record: TRecord) {
    const [projected] = await this.relation.withParticipants(
      record ? [record] : [],
    );
    return projected ?? record;
  }

  override async create(props: Parameters<Service["create"]>[0]) {
    const row = await this.relation.create(props);
    return this.project(row);
  }

  override async findOrCreate(props: Parameters<Service["findOrCreate"]>[0]) {
    const result = await this.relation.findOrCreate(props);
    const entity = await this.project(result.entity);
    return { ...result, entity };
  }

  override async update(props: Parameters<Service["update"]>[0]) {
    const row = await this.relation.update(props);
    return row ? this.project(row) : null;
  }

  override async delete(props: { id: string }) {
    const row = await this.relation.delete(props);
    return this.project(row);
  }
}
