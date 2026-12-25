import {
  CRUDService,
  recordReadScope,
  type FindServiceProps,
} from "@sps/shared-backend-api";
import {
  route,
  type IModel,
} from "@sps/rbac/relations/subjects-to-identities/sdk/model";
import { UUID_VALUE_REGEX } from "@sps/shared-utils";
import { RecordsRepository, type Repository } from "../../repository";
import type { Service } from ".";

/** Stored records include outbound connections, which never authenticate a Subject. */
export class Records extends CRUDService<IModel> {
  declare repository: Repository;

  constructor(private readonly owner: Service) {
    super(owner.repository);
  }

  private async collectionRepository() {
    const visibility = await recordReadScope(route, this.repository.Table.id);
    return new RecordsRepository(this.repository, visibility);
  }

  override async find(props?: FindServiceProps) {
    const repository = await this.collectionRepository();
    return repository.find(props);
  }

  override async count(props?: FindServiceProps) {
    const repository = await this.collectionRepository();
    return repository.count(props);
  }

  override async findById(
    props: Parameters<CRUDService<IModel>["findById"]>[0],
  ) {
    const records = new CRUDService<IModel>(
      new RecordsRepository(this.repository),
    );
    return records.findById(props);
  }

  override async restore(props: Parameters<CRUDService<IModel>["restore"]>[0]) {
    const records = await this.collectionRepository();
    return records.restore(props);
  }

  override async destroy(props: Parameters<CRUDService<IModel>["destroy"]>[0]) {
    const records = await this.collectionRepository();
    return records.destroy(props);
  }

  override create(props: Parameters<Service["create"]>[0]) {
    return this.owner.create(props);
  }

  override findOrCreate(props: Parameters<Service["findOrCreate"]>[0]) {
    return this.owner.findOrCreate(props);
  }

  override async update(props: Parameters<Service["update"]>[0]) {
    const record = await this.owner.update(props);
    if (!record && UUID_VALUE_REGEX.test(props.id)) {
      const connection = await this.repository.historicalProviderConnection(
        props.id,
      );
      if (connection) {
        throw new Error(
          "Permission error. Manage provider identities through the Subject provider connection",
        );
      }
    }
    return record;
  }

  override async delete(props: { id: string }) {
    if (!UUID_VALUE_REGEX.test(props.id)) {
      throw new Error("Validation error. Invalid relation ID");
    }
    const connection = await this.repository.historicalProviderConnection(
      props.id,
    );
    if (!connection) {
      return this.owner.delete(props);
    }

    return this.repository.withProviderSubjectLock(
      connection.subjectId,
      async () => {
        const row = await this.repository.lockProviderConnection(props.id);
        if (!row) {
          throw new Error("Not found. Provider identity relation");
        }
        if (
          row.variant === "provider-connection-history" ||
          (await this.repository.hasConnectionExecution(row.id))
        ) {
          throw new Error(
            "Conflict error. The provider connection is retained for its history",
          );
        }
        const records = new CRUDService<IModel>(
          new RecordsRepository(this.repository),
        );
        return records.delete(props);
      },
    );
  }
}
