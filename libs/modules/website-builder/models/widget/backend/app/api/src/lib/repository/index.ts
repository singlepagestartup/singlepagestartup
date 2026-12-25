import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  activeRecord,
  DatabaseRepository,
  type ISeedResult,
} from "@sps/shared-backend-api";
import { Table } from "@sps/website-builder/models/widget/backend/repository/database";
import { protectedTextWidgetVariant } from "@sps/website-builder/models/widget/sdk/model";
import { and, eq } from "drizzle-orm";
import { PublicationMaterialRepository } from "./publication-material";

type TWidgetText = Pick<typeof Table.$inferInsert, "title" | "description">;

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  get publicationMaterials() {
    return new PublicationMaterialRepository(this.db);
  }

  findProtectedByIds(ids: string[]) {
    if (ids.length === 0) {
      return Promise.resolve([]);
    }
    return this.find({
      params: {
        filters: {
          and: [
            { column: "id", method: "inArray", value: ids },
            {
              column: "variant",
              method: "eq",
              value: protectedTextWidgetVariant,
            },
          ],
        },
      },
    });
  }

  async lockProtectedText(widgetId: string) {
    const [widget] = await this.db
      .select({ id: Table.id })
      .from(Table)
      .where(
        and(
          activeRecord(Table),
          eq(Table.id, widgetId),
          eq(Table.variant, protectedTextWidgetVariant),
        ),
      )
      .for("update");
    return widget;
  }

  createProtectedText({ title, description }: TWidgetText) {
    return this.insert({
      title,
      description,
      adminTitle: title?.ru || title?.en || undefined,
      variant: protectedTextWidgetVariant,
    });
  }

  updateProtectedText(
    id: string,
    { title, description }: TWidgetText,
  ): Promise<typeof Table.$inferSelect | undefined> {
    return this.consumeFirstByField(
      "id",
      id,
      { title, description, adminTitle: title?.ru || title?.en || undefined },
      {
        and: [
          {
            column: "variant",
            method: "eq",
            value: protectedTextWidgetVariant,
          },
        ],
      },
    );
  }

  override seed(props?: { seeds: ISeedResult[] }) {
    return this.inTransaction(() => super.seed(props));
  }
}
