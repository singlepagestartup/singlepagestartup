import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  activeRecord,
  trackRepositoryRead,
  DatabaseRepository,
  type ISeedResult,
} from "@sps/shared-backend-api";
import { Table } from "@sps/website-builder/models/widget/backend/repository/database";
import { and, eq } from "drizzle-orm";
import { PublicationMaterialRepository } from "./publication-material";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  get publicationMaterials() {
    return new PublicationMaterialRepository(this.db);
  }

  async lockById(id: string) {
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "id", method: "eq", value: id }],
    });
    const [widget] = await this.db
      .select({ id: Table.id })
      .from(Table)
      .where(and(activeRecord(Table), eq(Table.id, id)))
      .for("update");
    return widget;
  }

  override seed(props?: { seeds: ISeedResult[] }) {
    return this.inTransaction(() => super.seed(props));
  }
}
