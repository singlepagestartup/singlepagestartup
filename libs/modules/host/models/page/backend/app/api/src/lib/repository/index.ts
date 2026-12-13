import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { DatabaseRepository } from "@sps/shared-backend-api";
import { Table } from "@sps/host/models/page/backend/repository/database";
import { SearchRepository } from "./search";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  get search() {
    return new SearchRepository(this.db);
  }
}
