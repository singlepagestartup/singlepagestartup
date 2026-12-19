import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { sql } from "drizzle-orm";
import { DatabaseRepository } from "@sps/shared-backend-api";
import { Table } from "@sps/host/models/page/backend/repository/database";
import { IndexingRepository } from "./indexing";
import { SearchRepository } from "./search";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  // Serialize graph checks with the write so concurrent edits cannot close a cycle.
  withRedirectWrite<T>(operation: () => Promise<T>) {
    return this.inTransaction(async () => {
      await this.db.execute(
        sql`select pg_advisory_xact_lock(hashtextextended('host:page:redirect', 0))`,
      );
      return operation();
    });
  }

  indexing(origin: string) {
    return new IndexingRepository(this.db, origin);
  }

  get search() {
    return new SearchRepository(this.db);
  }
}
