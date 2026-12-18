import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { DatabaseRepository } from "@sps/shared-backend-api";
import { Table } from "@sps/host/models/page/backend/repository/database";
import { IndexingRepository } from "./indexing";
import { SearchRepository } from "./search";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  indexing(origin: string) {
    return new IndexingRepository(this.db, origin);
  }

  get search() {
    return new SearchRepository(this.db);
  }
}
