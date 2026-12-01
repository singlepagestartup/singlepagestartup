import "reflect-metadata";
import { eq, sql } from "drizzle-orm";
import { injectFromBase, injectable } from "inversify";
import {
  type ISeedResult,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import {
  Table,
  insertSchema,
} from "@sps/billing/models/currency/backend/repository/database";
import { CurrencyRateRepository } from "./rates";

type Currency = typeof Table.$inferSelect;
type CurrencyInput = typeof Table.$inferInsert;

@injectable()
@injectFromBase()
export class Repository extends CurrencyRateRepository {
  private async lockRateConfiguration() {
    // The configuration references another Currency within the same model.
    // Serialize changing a reference with deleting that currency.
    await this.db.execute(
      sql`SELECT pg_advisory_xact_lock(hashtext('billing.currency.rate-settings'), 0)`,
    );
  }

  private async checkRateConfiguration(config: Partial<CurrencyInput>) {
    if (
      config.rateFetchEnabled &&
      (!config.rateProvider || !config.rateQuoteCurrencyId)
    ) {
      throw new Error(
        "Validation error. Choose a rate provider and quote currency before enabling rate imports",
      );
    }
    if (config.rateQuoteCurrencyId) {
      if (config.id === config.rateQuoteCurrencyId) {
        throw new Error(
          "Validation error. Base and quote currencies must be different",
        );
      }
      const [quote] = await this.db
        .select({ id: Table.id })
        .from(Table)
        .where(eq(Table.id, config.rateQuoteCurrencyId));
      if (!quote) {
        throw new Error("Validation error. Quote currency does not exist");
      }
    }
  }

  override async insert(data: CurrencyInput) {
    if (!data.rateQuoteCurrencyId && !data.rateFetchEnabled) {
      return super.insert(data);
    }
    return withConsistencyTransaction(this.db, async () => {
      await this.lockRateConfiguration();
      const config = insertSchema.partial().parse(data);
      await this.checkRateConfiguration(config);
      const row = await super.insert(data);
      await this.syncLegacySchedule(row);
      return row;
    });
  }

  override async updateFirstByField(
    field: string,
    value: unknown,
    data: Partial<CurrencyInput>,
  ) {
    try {
      return await this.updateCurrency(field, value, data);
    } catch (error) {
      // Drizzle retains the database trigger's domain error as the cause.
      if (
        error instanceof Error &&
        error.cause instanceof Error &&
        error.cause.message.startsWith(
          "Conflict error. Balance or open obligation",
        )
      ) {
        throw error.cause;
      }
      throw error;
    }
  }

  private async updateCurrency(
    field: string,
    value: unknown,
    data: Partial<CurrencyInput>,
  ) {
    if (
      ![
        "rateFetchIntervalSeconds",
        "rateQuoteCurrencyId",
        "rateFetchEnabled",
        "rateProvider",
      ].some((key) => Object.hasOwn(data, key))
    ) {
      return super.updateFirstByField(field, value, data);
    }
    return withConsistencyTransaction(this.db, async () => {
      await this.lockRateConfiguration();
      const current: Currency | undefined = await this.findFirstByField(
        field,
        value,
      );
      if (!current) {
        throw new Error("Not Found error. Currency does not exist");
      }
      const settings = insertSchema
        .pick({
          rateProvider: true,
          rateQuoteCurrencyId: true,
          rateFetchEnabled: true,
        })
        .partial()
        .parse(data);
      await this.checkRateConfiguration({ ...current, ...settings });
      const row: Currency = await super.updateFirstByField(field, value, data);
      if (
        [
          "rateQuoteCurrencyId",
          "rateFetchEnabled",
          "rateProvider",
          "rateFetchIntervalSeconds",
        ].some((key) => Object.hasOwn(data, key))
      ) {
        await this.syncLegacySchedule(row, current);
      }
      return row;
    });
  }

  override async deleteFirstByField(field: string, value: unknown) {
    return withConsistencyTransaction(this.db, async () => {
      await this.lockRateConfiguration();
      const currency: Currency | undefined = await this.findFirstByField(
        field,
        value,
      );
      if (!currency) {
        return;
      }
      const [reference] = await this.db
        .select({ id: Table.id })
        .from(Table)
        .where(eq(Table.rateQuoteCurrencyId, currency.id))
        .limit(1);
      if (reference) {
        throw new Error(
          "Conflict error. A rate configuration uses this quote currency",
        );
      }
      return super.deleteFirstByField("id", currency.id);
    });
  }

  protected override selectDumpRecords(records: Currency[]) {
    return Promise.resolve(
      records.map((record) => ({ ...record, rateFetchCheckpoint: null })),
    );
  }

  override async seed(props?: { seeds: ISeedResult[] }) {
    // Currency UUIDs are regenerated during seeding. Apply same-model references
    // after every Currency has a destination ID, preserving skipped newer rows.
    return withConsistencyTransaction(this.db, async () => {
      const deferred = new Map<string, { quoteId: string; enabled: boolean }>();
      const write = async (data: CurrencyInput, id?: string) => {
        if (!data.rateQuoteCurrencyId) {
          return id
            ? this.updateFirstByField("id", id, data)
            : this.insert(data);
        }
        const unlinked = {
          ...data,
          rateFetchEnabled: false,
          rateQuoteCurrencyId: null,
        };
        const row = id
          ? await this.updateFirstByField("id", id, unlinked)
          : await this.insert(unlinked);
        deferred.set(row.id, {
          quoteId: data.rateQuoteCurrencyId,
          enabled: data.rateFetchEnabled ?? false,
        });
        return row;
      };
      const result = await super.seed(props, {
        insert: (data) => write(data),
        update: (id, data) => write(data, id),
      });
      const ids = new Map(
        result.seeds.map((item) => [item.dump.id, item.new.id]),
      );
      for (const item of result.seeds) {
        const settings = deferred.get(item.new.id);
        if (!settings) {
          continue;
        }
        const quoteId = ids.get(settings.quoteId);
        if (!quoteId) {
          throw new Error(
            "Configuration error. Currency dump is missing its configured quote currency",
          );
        }
        item.new = await this.updateFirstByField("id", item.new.id, {
          rateQuoteCurrencyId: quoteId,
          rateFetchEnabled: settings.enabled,
          updatedAt: item.new.updatedAt,
        });
      }
      return result;
    });
  }
}
