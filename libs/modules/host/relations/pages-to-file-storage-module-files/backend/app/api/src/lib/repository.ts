import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { DatabaseRepository, type ISeedResult } from "@sps/shared-backend-api";
import { Table } from "@sps/host/relations/pages-to-file-storage-module-files/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  protected override prepareWritableData(data: typeof Table.$inferInsert) {
    delete data.id;
    return super.prepareWritableData(data);
  }

  override seed(props?: { seeds: ISeedResult[] }) {
    return this.inTransaction(() =>
      super.seed(props, {
        insert: (data) => this.insertSeedRecord(data),
        update: (id, data) => this.updateFirstByField("id", id, data),
      }),
    );
  }
}
