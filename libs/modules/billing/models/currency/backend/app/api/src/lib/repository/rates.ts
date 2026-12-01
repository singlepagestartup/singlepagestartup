import Decimal from "decimal.js";
import "reflect-metadata";
import { and, asc, eq, gte, lt, sql, or, inArray } from "drizzle-orm";
import { injectFromBase, injectable } from "inversify";
import {
  DatabaseRepository,
  trackRepositoryRead,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import { Table } from "@sps/billing/models/currency/backend/repository/database";
import {
  Table as Pairs,
  Schedule as Sources,
  Observation as Rates,
} from "@sps/billing/relations/currencies-to-currencies/backend/repository/database";
import type {
  IRateSourceSettings,
  IDailyCandleQuery,
  ICurrencyRateRefreshResult,
  ICurrencyRateSource,
} from "@sps/billing/models/currency/sdk/model/src/lib/rates";

@injectable()
@injectFromBase()
export class CurrencyRateRepository extends DatabaseRepository<typeof Table> {
  async currencyPair(id: string) {
    await trackRepositoryRead(Pairs, this.db, {
      and: [{ column: "id", method: "eq", value: id }],
    });
    const [pair] = await this.db.select().from(Pairs).where(eq(Pairs.id, id));
    if (!pair) {
      throw new Error("Not found. Currency pair");
    }
    return pair;
  }

  async currencyPairs(currencyId?: string) {
    await trackRepositoryRead(Pairs, this.db);
    return this.db
      .select()
      .from(Pairs)
      .where(
        currencyId
          ? or(
              eq(Pairs.baseCurrencyId, currencyId),
              eq(Pairs.quoteCurrencyId, currencyId),
            )
          : undefined,
      )
      .orderBy(asc(Pairs.id));
  }

  async listRateSources(pairId?: string) {
    await trackRepositoryRead(
      Sources,
      this.db,
      pairId
        ? { and: [{ column: "pairId", method: "eq", value: pairId }] }
        : undefined,
    );
    return this.db
      .select()
      .from(Sources)
      .where(pairId ? eq(Sources.pairId, pairId) : undefined)
      .orderBy(asc(Sources.id));
  }

  async ensurePair(
    input: Pick<IRateSourceSettings, "baseCurrencyId" | "quoteCurrencyId">,
  ) {
    return withConsistencyTransaction(this.db, () => this.registerPair(input));
  }

  private async registerPair({
    baseCurrencyId,
    quoteCurrencyId,
  }: Pick<IRateSourceSettings, "baseCurrencyId" | "quoteCurrencyId">) {
    await this.db
      .insert(Pairs)
      .values({ baseCurrencyId, quoteCurrencyId })
      .onConflictDoNothing();
    const [pair] = await this.db
      .select()
      .from(Pairs)
      .where(
        or(
          and(
            eq(Pairs.baseCurrencyId, baseCurrencyId),
            eq(Pairs.quoteCurrencyId, quoteCurrencyId),
          ),
          and(
            eq(Pairs.baseCurrencyId, quoteCurrencyId),
            eq(Pairs.quoteCurrencyId, baseCurrencyId),
          ),
        ),
      );
    return pair;
  }

  async configureRateSource(input: IRateSourceSettings) {
    const { baseCurrencyId, quoteCurrencyId, enabled, intervalSeconds } = input;
    return withConsistencyTransaction(this.db, async () => {
      const pair = await this.registerPair({ baseCurrencyId, quoteCurrencyId });
      const [source] = await this.db
        .insert(Sources)
        .values({ pairId: pair.id, ...input })
        .onConflictDoUpdate({
          target: [
            Sources.baseCurrencyId,
            Sources.quoteCurrencyId,
            Sources.provider,
          ],
          set: { enabled, intervalSeconds, updatedAt: new Date() },
        })
        .returning();
      return source;
    });
  }

  protected async syncLegacySchedule(
    current: typeof Table.$inferSelect,
    prior?: typeof Table.$inferSelect,
  ) {
    if (
      prior?.rateQuoteCurrencyId &&
      prior.rateProvider &&
      (prior.rateQuoteCurrencyId !== current.rateQuoteCurrencyId ||
        prior.rateProvider !== current.rateProvider)
    ) {
      await this.db
        .update(Sources)
        .set({ enabled: false, updatedAt: new Date() })
        .where(
          and(
            eq(Sources.baseCurrencyId, prior.id),
            eq(Sources.quoteCurrencyId, prior.rateQuoteCurrencyId),
            eq(Sources.provider, prior.rateProvider),
          ),
        );
    }
    if (current.rateProvider && current.rateQuoteCurrencyId) {
      await this.configureRateSource({
        baseCurrencyId: current.id,
        quoteCurrencyId: current.rateQuoteCurrencyId,
        provider: current.rateProvider,
        intervalSeconds: current.rateFetchIntervalSeconds,
        enabled: current.rateFetchEnabled,
      });
    }
  }

  async dueRateSourceIds(asOf: Date) {
    const rows = await this.db
      .select({ id: Sources.id })
      .from(Sources)
      .where(
        and(
          eq(Sources.enabled, true),
          sql`(${Sources.through} IS NULL OR ${Sources.pendingThrough} IS NOT NULL OR ${Sources.through} + ${Sources.intervalSeconds} * interval '1 second' <= ${asOf.toISOString()}::timestamptz)`,
        ),
      )
      .orderBy(asc(Sources.id));
    return rows.map(({ id }) => id);
  }

  async dueRateCurrencyIds(asOf: Date) {
    const ids = await this.dueRateSourceIds(asOf);
    if (!ids.length) {
      return [];
    }
    const rows = await this.db
      .selectDistinct({ id: Sources.baseCurrencyId })
      .from(Sources)
      .where(inArray(Sources.id, ids));
    return rows.map(({ id }) => id);
  }

  async withRateRefresh(
    currencyId: string,
    asOf: Date,
    manual: boolean,
    fetch: ICurrencyRateSource["fetchRates"],
  ): Promise<ICurrencyRateRefreshResult> {
    const [currency] = await this.db
      .select()
      .from(Table)
      .where(eq(Table.id, currencyId));
    if (!currency) {
      throw new Error("Not Found error. Currency does not exist");
    }
    if (!currency.rateQuoteCurrencyId || !currency.rateProvider) {
      return { status: "disabled", inserted: 0 };
    }
    const [source] = await this.db
      .select({ id: Sources.id })
      .from(Sources)
      .where(
        and(
          eq(Sources.baseCurrencyId, currencyId),
          eq(Sources.quoteCurrencyId, currency.rateQuoteCurrencyId),
          eq(Sources.provider, currency.rateProvider),
        ),
      );
    if (!source) {
      return { status: "disabled", inserted: 0 };
    }
    return this.withSourceRefresh(source.id, asOf, manual, fetch);
  }

  async withSourceRefresh(
    sourceId: string,
    asOf: Date,
    manual: boolean,
    fetch: ICurrencyRateSource["fetchRates"],
    range?: { from: Date; to: Date },
  ): Promise<ICurrencyRateRefreshResult> {
    return this.db.transaction(async (tx) => {
      const [source] = await tx
        .select()
        .from(Sources)
        .where(eq(Sources.id, sourceId))
        .for("no key update", { skipLocked: true });
      if (!source) {
        const [exists] = await tx
          .select({ id: Sources.id })
          .from(Sources)
          .where(eq(Sources.id, sourceId));
        if (!exists) {
          throw new Error("Not found. Currency rate source");
        }
        return { status: "busy", inserted: 0 };
      }
      if (!source.enabled) {
        return { status: "disabled", inserted: 0 };
      }
      const {
        provider,
        baseCurrencyId,
        quoteCurrencyId,
        pairId,
        intervalSeconds,
      } = source;
      const interval = intervalSeconds * 1000;
      if (
        range &&
        (!Number.isFinite(+range.from) ||
          !Number.isFinite(+range.to) ||
          range.to > asOf ||
          range.to <= range.from ||
          +range.to - +range.from > 31 * 86400000)
      ) {
        throw new Error(
          "Validation error. Choose a past observation range up to 31 days",
        );
      }
      const from =
        range?.from ?? source.through ?? new Date(asOf.getTime() - interval);
      if (
        asOf <= from ||
        (!manual &&
          !source.pendingThrough &&
          from.getTime() + interval > asOf.getTime())
      ) {
        return { status: "not-due", inserted: 0 };
      }
      const to =
        range?.to ??
        new Date(Math.min(asOf.getTime(), from.getTime() + 31 * 86400000));
      const currencies = await tx
        .select({ id: Table.id, slug: Table.slug })
        .from(Table)
        .where(inArray(Table.id, [baseCurrencyId, quoteCurrencyId]));
      const slug = new Map(currencies.map((row) => [row.id, row.slug]));
      const observations = await fetch({
        provider,
        baseCurrencyId,
        quoteCurrencyId,
        baseCurrencySlug: slug.get(baseCurrencyId)!,
        quoteCurrencySlug: slug.get(quoteCurrencyId)!,
        intervalSeconds,
        from,
        to,
      });
      const rows = new Map<string, typeof Rates.$inferInsert>();
      for (const {
        observedAt,
        rate,
        priceKind = "reference",
      } of observations) {
        if (
          !(observedAt instanceof Date) ||
          !Number.isFinite(observedAt.getTime()) ||
          observedAt <= from ||
          observedAt > to ||
          !["reference", "bid", "ask"].includes(priceKind) ||
          typeof rate !== "string" ||
          !/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(rate) ||
          !/[1-9]/.test(rate)
        ) {
          throw new Error(
            "Validation error. Invalid currency rate observation or timestamp",
          );
        }
        const key = priceKind + ":" + observedAt.toISOString();
        const previous = rows.get(key);
        if (previous && !new Decimal(previous.rate).eq(rate)) {
          throw new Error(
            "Conflict error. Source returned two rates for one timestamp",
          );
        }
        rows.set(key, {
          pairId,
          provider,
          baseCurrencyId,
          quoteCurrencyId,
          priceKind,
          observedAt,
          rate,
        });
      }
      const values = Array.from(rows.values());
      let inserted = 0;
      for (let offset = 0; offset < values.length; offset += 1000) {
        const batch = values.slice(offset, offset + 1000);
        const added = await tx
          .insert(Rates)
          .values(batch)
          .onConflictDoNothing()
          .returning({ id: Rates.id });
        if (added.length < batch.length) {
          const saved = await tx
            .select({
              observedAt: Rates.observedAt,
              priceKind: Rates.priceKind,
              rate: Rates.rate,
            })
            .from(Rates)
            .where(
              and(
                eq(Rates.pairId, pairId),
                eq(Rates.baseCurrencyId, baseCurrencyId),
                eq(Rates.provider, provider),
                inArray(
                  Rates.observedAt,
                  batch.map((row) => row.observedAt),
                ),
              ),
            );
          for (const row of saved) {
            const incoming = rows.get(
              row.priceKind + ":" + row.observedAt.toISOString(),
            );
            if (incoming && !new Decimal(incoming.rate).eq(row.rate)) {
              throw new Error(
                "Conflict error. Source changed a saved observation",
              );
            }
          }
        }
        inserted += added.length;
      }
      if (!range) {
        await tx
          .update(Sources)
          .set({
            through: to,
            pendingThrough: to < asOf ? asOf : null,
            updatedAt: new Date(),
          })
          .where(eq(Sources.id, sourceId));
      }
      return { status: "imported", inserted };
    });
  }

  async dailyCandles(
    input: Omit<IDailyCandleQuery, "from" | "to" | "limit"> & {
      from: Date;
      to: Date;
      limit: number;
    },
  ) {
    await trackRepositoryRead(Rates, this.db, {
      and: [{ column: "pairId", method: "eq", value: input.pairId }],
    });
    const day = sql<string>`to_char(${Rates.observedAt} AT TIME ZONE 'UTC','YYYY-MM-DD')`;
    return this.db
      .select({
        day,
        open: sql<string>`(array_agg(${Rates.rate} ORDER BY ${Rates.observedAt}))[1]::text`,
        high: sql<string>`max(${Rates.rate})::text`,
        low: sql<string>`min(${Rates.rate})::text`,
        close: sql<string>`(array_agg(${Rates.rate} ORDER BY ${Rates.observedAt} DESC))[1]::text`,
        count: sql<number>`count(*)::integer`,
      })
      .from(Rates)
      .where(
        and(
          eq(Rates.pairId, input.pairId),
          eq(Rates.baseCurrencyId, input.baseCurrencyId),
          eq(Rates.provider, input.provider),
          eq(Rates.priceKind, input.priceKind),
          gte(Rates.observedAt, input.from),
          lt(Rates.observedAt, input.to),
        ),
      )
      .groupBy(day)
      .orderBy(day)
      .limit(input.limit);
  }

  async rateHistory(input: {
    baseCurrencyId: string;
    quoteCurrencyId: string;
    provider: string;
    from: Date;
    to: Date;
    limit: number;
  }) {
    await trackRepositoryRead(Rates, this.db, {
      and: [
        { column: "baseCurrencyId", method: "eq", value: input.baseCurrencyId },
      ],
    });
    return this.db
      .select({ observedAt: Rates.observedAt, rate: Rates.rate })
      .from(Rates)
      .where(
        and(
          eq(Rates.baseCurrencyId, input.baseCurrencyId),
          eq(Rates.quoteCurrencyId, input.quoteCurrencyId),
          eq(Rates.provider, input.provider),
          eq(Rates.priceKind, "reference"),
          gte(Rates.observedAt, input.from),
          lt(Rates.observedAt, input.to),
        ),
      )
      .orderBy(asc(Rates.observedAt))
      .limit(input.limit);
  }
}
