import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { DatabaseRepository } from "@sps/shared-backend-api";
import { Table } from "@sps/host/relations/pages-to-file-storage-module-files/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  protected override prepareWritableData(data: typeof Table.$inferInsert) {
    delete data.id;
    return super.prepareWritableData(data);
  }
}
