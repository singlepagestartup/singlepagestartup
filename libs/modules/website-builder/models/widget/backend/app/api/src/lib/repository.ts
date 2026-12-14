import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  DatabaseRepository,
  readDump,
  trackRepositoryRead,
  type ISeedResult,
} from "@sps/shared-backend-api";
import { Table } from "@sps/website-builder/models/widget/backend/repository/database";
import { protectedTextWidgetVariant } from "@sps/website-builder/models/widget/sdk/model";
import { and, eq, inArray, ne, not, or, type SQL } from "drizzle-orm";

export interface IProtectedWidgetGuard {
  predicate(widgetId: typeof Table.id): SQL;
  trackRead(): Promise<void>;
  protectedSeedWidgetIds(): Promise<Set<string>>;
}

type TWidgetScope = "public" | "protected" | "seed";
type TWidgetText = Pick<typeof Table.$inferInsert, "title" | "description">;

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  protectedWidgetGuard?: IProtectedWidgetGuard;
  private scope: TWidgetScope = "public";

  private withScope(scope: TWidgetScope): Repository {
    return Object.assign(Object.create(this), { scope });
  }

  protected override get readScope() {
    if (this.scope === "seed") {
      return undefined;
    }
    const marked = eq(Table.variant, protectedTextWidgetVariant);
    const legacy = this.protectedWidgetGuard?.predicate(Table.id);
    const protectedWidget = legacy ? or(marked, legacy)! : marked;
    return this.scope === "protected" ? protectedWidget : not(protectedWidget);
  }

  protected override async trackRead(
    filters?: Parameters<typeof trackRepositoryRead>[2],
  ) {
    await super.trackRead(filters);
    await this.protectedWidgetGuard?.trackRead();
  }

  findProtectedByIds(ids: string[]) {
    if (ids.length === 0) {
      return Promise.resolve([]);
    }
    return this.withScope("protected").find({
      params: {
        filters: { and: [{ column: "id", method: "inArray", value: ids }] },
      },
    });
  }

  createProtectedText(data: TWidgetText) {
    return this.insert({
      ...data,
      adminTitle: data.title?.ru || data.title?.en || undefined,
      variant: protectedTextWidgetVariant,
    });
  }

  async updateProtectedText(id: string, data: TWidgetText) {
    return this.withScope("protected").consumeFirstByField("id", id, {
      ...data,
      adminTitle: data.title?.ru || data.title?.en || undefined,
      updatedAt: new Date(),
      variant: protectedTextWidgetVariant,
    });
  }

  async markProtectedText(ids: string[]) {
    if (ids.length === 0) {
      return;
    }
    await this.db
      .update(Table)
      .set({
        variant: protectedTextWidgetVariant,
        updatedAt: new Date(),
      })
      .where(
        and(
          inArray(Table.id, ids),
          ne(Table.variant, protectedTextWidgetVariant),
        ),
      );
  }

  override async dump() {
    if (!this.protectedWidgetGuard) {
      throw new Error(
        "Configuration error. Widget visibility must be configured before export",
      );
    }
    return super.dump();
  }

  override seed(props?: { seeds: ISeedResult[] }) {
    return this.inTransaction(async () => {
      const seed = this.withScope("seed");
      const ids = await this.protectedWidgetGuard?.protectedSeedWidgetIds();
      if (ids?.size) {
        const snapshot = await readDump<typeof Table.$inferSelect>(
          this.configuration.repository.dump.directory,
        );
        const slugs = snapshot
          .filter(({ id }) => ids.has(id))
          .map(({ slug }) => slug);
        if (slugs.length) {
          await this.db
            .update(Table)
            .set({ variant: protectedTextWidgetVariant })
            .where(
              and(
                inArray(Table.slug, slugs),
                ne(Table.variant, protectedTextWidgetVariant),
              ),
            );
        }
      }

      return super.seed.call(seed, props, {
        insert: (data) =>
          seed.insert(
            ids?.has(data.id ?? "")
              ? { ...data, variant: protectedTextWidgetVariant }
              : data,
          ),
        update: async (id, data) => {
          const [protectedWidget] = await this.findProtectedByIds([id]);
          if (protectedWidget) {
            return protectedWidget;
          }
          return seed.updateFirstByField("id", id, data);
        },
      });
    });
  }
}
