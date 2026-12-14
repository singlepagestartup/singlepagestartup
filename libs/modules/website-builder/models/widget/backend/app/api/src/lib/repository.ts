import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  DatabaseRepository,
  trackRepositoryRead,
  withConsistencySnapshot,
  type ISeedResult,
} from "@sps/shared-backend-api";
import { Table } from "@sps/website-builder/models/widget/backend/repository/database";
import { protectedTextWidgetVariant } from "@sps/website-builder/models/widget/sdk/model";
import { and, asc, count, desc, eq, ne, sql } from "drizzle-orm";
import { z } from "zod";

type TWidgetText = Pick<typeof Table.$inferInsert, "title" | "description">;

interface IProtectedTextSearch {
  search?: string;
  offset: number;
  limit: number;
}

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

  findProtectedByIds(ids: string[], limit?: number) {
    if (ids.length === 0) {
      return Promise.resolve([]);
    }
    return this.protectedRepository().find({
      params: {
        limit,
        filters: { and: [{ column: "id", method: "inArray", value: ids }] },
      },
    });
  }

  listProtectedText({ search, offset, limit }: IProtectedTextSearch) {
    return withConsistencySnapshot(async () => {
      const uuid = z.uuid().safeParse(search);
      let searchCondition;
      if (uuid.success) {
        searchCondition = eq(Table.id, uuid.data);
      } else if (search) {
        searchCondition = sql`exists (
          select 1 from jsonb_each_text(${Table.title}) as localized
          where position(lower(${search}) in lower(localized.value)) > 0
        )`;
      }
      const filters = and(
        eq(Table.variant, protectedTextWidgetVariant),
        searchCondition,
      );
      await trackRepositoryRead(
        Table,
        this.db,
        uuid.success
          ? { and: [{ column: "id", method: "eq", value: uuid.data }] }
          : undefined,
      );
      const [totals] = await this.db
        .select({ total: count() })
        .from(Table)
        .where(filters);
      const items = await this.db
        .select({
          id: Table.id,
          title: Table.title,
          updatedAt: Table.updatedAt,
        })
        .from(Table)
        .where(filters)
        .orderBy(desc(Table.updatedAt), asc(Table.id))
        .limit(limit)
        .offset(offset);
      return { items, total: totals?.total ?? 0 };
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

  async updateProtectedText(
    id: string,
    { title, description }: TWidgetText,
    expectedUpdatedAt?: Date,
  ) {
    const adminTitle = title?.ru || title?.en || undefined;
    const text = this.insertSchema
      .partial()
      .parse({ title, description, adminTitle });
    // The API exposes millisecond ISO timestamps. Existing rows can contain
    // microseconds, and two writes in the same millisecond need distinct versions.
    const storedVersion = sql`date_trunc('milliseconds', ${Table.updatedAt})`;
    const versionCondition = expectedUpdatedAt
      ? sql`${storedVersion} = ${expectedUpdatedAt.toISOString()}::timestamp`
      : undefined;
    const [widget] = await this.db
      .update(Table)
      .set({
        title: title === undefined ? undefined : text.title,
        description: description === undefined ? undefined : text.description,
        adminTitle: adminTitle === undefined ? undefined : text.adminTitle,
        updatedAt: sql`greatest(
          ${storedVersion} + interval '1 millisecond',
          date_trunc('milliseconds', clock_timestamp() at time zone 'UTC')
        )`,
      })
      .where(
        and(
          eq(Table.id, id),
          eq(Table.variant, protectedTextWidgetVariant),
          versionCondition,
        ),
      )
      .returning();
    return widget
      ? (this.selectSchema.parse(widget) as typeof Table.$inferSelect)
      : undefined;
  }

  override seed(props?: { seeds: ISeedResult[] }) {
    return this.inTransaction(() => super.seed(props));
  }
}
