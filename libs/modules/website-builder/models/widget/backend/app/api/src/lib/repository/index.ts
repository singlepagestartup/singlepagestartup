import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  DatabaseRepository,
  withConsistencySnapshot,
  type ISeedResult,
} from "@sps/shared-backend-api";
import { Table } from "@sps/website-builder/models/widget/backend/repository/database";
import {
  protectedTextWidgetVariant,
  type IPublicationMaterial,
} from "@sps/website-builder/models/widget/sdk/model";
import { and, eq } from "drizzle-orm";
import { PublicationMaterialRepository } from "./publication-material";

type TWidgetText = Pick<typeof Table.$inferInsert, "title" | "description">;

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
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

  publicationMaterial(widgetId: string) {
    return withConsistencySnapshot(async () => {
      const [widget] = await this.findProtectedByIds([widgetId]);
      if (!widget) {
        return undefined;
      }
      return new PublicationMaterialRepository(this.db).find(widget.id);
    });
  }

  publicationRecordPaths(widgetId: string): Promise<string[]> {
    return withConsistencySnapshot(() =>
      new PublicationMaterialRepository(this.db).recordPaths(widgetId),
    );
  }

  replacePublicationMaterial(
    widgetId: string,
    material: IPublicationMaterial | null,
  ) {
    return this.inTransaction(async () => {
      const [widget] = await this.db
        .select({ id: Table.id })
        .from(Table)
        .where(
          and(
            eq(Table.id, widgetId),
            eq(Table.variant, protectedTextWidgetVariant),
          ),
        )
        .for("update");
      if (!widget) {
        throw new Error("Not Found error. Protected Widget not found");
      }
      await new PublicationMaterialRepository(this.db).replace(
        widget.id,
        material,
      );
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
