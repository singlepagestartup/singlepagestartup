import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { DatabaseRepository, type ISeedResult } from "@sps/shared-backend-api";
import { Table } from "@sps/website-builder/models/widget/backend/repository/database";
import { protectedTextWidgetVariant } from "@sps/website-builder/models/widget/sdk/model";
import { eq, ne } from "drizzle-orm";

type TWidgetText = Pick<typeof Table.$inferInsert, "title" | "description">;

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  private scope: "public" | "protected" = "public";

  private protectedRepository(): Repository {
    return Object.assign(Object.create(this), { scope: "protected" });
  }

  protected override get readScope() {
    return this.scope === "protected"
      ? eq(Table.variant, protectedTextWidgetVariant)
      : ne(Table.variant, protectedTextWidgetVariant);
  }

  findProtectedByIds(ids: string[]) {
    if (ids.length === 0) {
      return Promise.resolve([]);
    }
    return this.protectedRepository().find({
      params: {
        filters: { and: [{ column: "id", method: "inArray", value: ids }] },
      },
    });
  }

  createProtectedText({ title, description }: TWidgetText) {
    return this.insert({
      title,
      description,
      adminTitle: title?.ru || title?.en || undefined,
      variant: protectedTextWidgetVariant,
    });
  }

  updateProtectedText(id: string, { title, description }: TWidgetText) {
    return this.protectedRepository().consumeFirstByField("id", id, {
      title,
      description,
      adminTitle: title?.ru || title?.en || undefined,
      updatedAt: new Date(),
    });
  }

  override seed(props?: { seeds: ISeedResult[] }) {
    return this.inTransaction(() => super.seed(props));
  }
}
