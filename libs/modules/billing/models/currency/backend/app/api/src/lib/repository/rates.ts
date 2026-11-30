import "reflect-metadata";
import { and, asc, eq, gte, lt, sql } from "drizzle-orm";
import { injectFromBase, injectable } from "inversify";
import {
  DatabaseRepository,
  trackRepositoryRead,
} from "@sps/shared-backend-api";
import { Table } from "@sps/billing/models/currency/backend/repository/database";
import { Table as Rates } from "@sps/billing/relations/currencies-to-currencies/backend/repository/database";
import type {
  ICurrencyRateRefreshResult,
  ICurrencyRateSource,
} from "@sps/billing/models/currency/sdk/model/src/lib/rates";

@injectable()
@injectFromBase()
export class CurrencyRateRepository extends DatabaseRepository<typeof Table> {
  async dueRateCurrencyIds(asOf: Date) {
    const rows = await this.db
      .select({ id: Table.id })
      .from(Table)
      .where(
        and(
          eq(Table.rateFetchEnabled, true),
          sql`(
          ${Table.rateFetchCheckpoint}->>'provider' IS DISTINCT FROM ${Table.rateProvider}
          OR ${Table.rateFetchCheckpoint}->>'quoteCurrencyId' IS DISTINCT FROM ${Table.rateQuoteCurrencyId}::text
          OR (${Table.rateFetchCheckpoint}->>'pendingThrough')::timestamptz IS NOT NULL
          OR (${Table.rateFetchCheckpoint}->>'through')::timestamptz
            + ${Table.rateFetchIntervalSeconds} * interval '1 second' <= ${asOf.toISOString()}::timestamptz
        )`,
        ),
      )
      .orderBy(asc(Table.id));
    return rows.map(({ id }) => id);
  }

  async withRateRefresh(
    currencyId: string,
    asOf: Date,
    manual: boolean,
    fetch: ICurrencyRateSource["fetchRates"],
  ): Promise<ICurrencyRateRefreshResult> {
    return this.db.transaction(async (tx) => {
      const [currency] = await tx
        .select()
        .from(Table)
        .where(eq(Table.id, currencyId))
        .for("no key update", { skipLocked: true });
      if (!currency) {
        const [exists] = await tx
          .select({ id: Table.id })
          .from(Table)
          .where(eq(Table.id, currencyId));
        if (!exists) {
          throw new Error("Not Found error. Currency does not exist");
        }
        return { status: "busy", inserted: 0 };
      }
      if (!currency.rateFetchEnabled) {
        return { status: "disabled", inserted: 0 };
      }

      const provider = currency.rateProvider;
      const quoteCurrencyId = currency.rateQuoteCurrencyId;
      if (!provider || !quoteCurrencyId) {
        throw new Error(
          "Configuration error. Currency rate source and quote currency are required",
        );
      }
      const checkpoint = currency.rateFetchCheckpoint;
      const samePair =
        checkpoint?.provider === provider &&
        checkpoint.quoteCurrencyId === quoteCurrencyId;
      const interval = currency.rateFetchIntervalSeconds * 1000;
      const from = new Date(
        samePair ? checkpoint.through : asOf.getTime() - interval,
      );
      const pending = samePair && checkpoint.pendingThrough;
      if (
        asOf <= from ||
        (!manual && !pending && from.getTime() + interval > asOf.getTime())
      ) {
        return { status: "not-due", inserted: 0 };
      }
      const [quote] = await tx
        .select({ slug: Table.slug })
        .from(Table)
        .where(eq(Table.id, quoteCurrencyId));
      if (!quote) {
        throw new Error(
          "Configuration error. The quote currency no longer exists",
        );
      }
      const windowEnd = Math.min(
        asOf.getTime(),
        from.getTime() + 31 * 86400000,
      );
      const to = new Date(windowEnd);
      const observations = await fetch({
        baseCurrencyId: currency.id,
        quoteCurrencyId,
        baseCurrencySlug: currency.slug,
        quoteCurrencySlug: quote.slug,
        provider,
        from,
        to,
        intervalSeconds: currency.rateFetchIntervalSeconds,
      });
      const ratesByTime = new Map<number, string>();
      for (const { observedAt, rate } of observations) {
        const timestamp =
          observedAt instanceof Date ? observedAt.getTime() : NaN;
        if (
          !Number.isFinite(timestamp) ||
          timestamp <= from.getTime() ||
          timestamp > windowEnd ||
          typeof rate !== "string" ||
          !/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(rate) ||
          !/[1-9]/.test(rate)
        ) {
          throw new Error(
            "Validation error. Invalid currency rate observation or timestamp",
          );
        }
        const previous = ratesByTime.get(timestamp);
        if (previous !== undefined && previous !== rate) {
          throw new Error(
            "Conflict error. Source returned two rates for one timestamp",
          );
        }
        ratesByTime.set(timestamp, rate);
      }
      const rows = Array.from(ratesByTime, ([at, rate]) => ({
        baseCurrencyId: currency.id,
        quoteCurrencyId,
        provider,
        observedAt: new Date(at),
        rate,
      }));
      let inserted = 0;
      // PostgreSQL bounds the number of parameters in one statement.
      for (let offset = 0; offset < rows.length; offset += 1000) {
        const additions = await tx
          .insert(Rates)
          .values(rows.slice(offset, offset + 1000))
          .onConflictDoNothing()
          .returning({ id: Rates.id });
        inserted += additions.length;
      }
      await tx
        .update(Table)
        .set({
          rateFetchCheckpoint: {
            provider,
            quoteCurrencyId,
            through: to.toISOString(),
            ...(to < asOf ? { pendingThrough: asOf.toISOString() } : {}),
          },
        })
        .where(eq(Table.id, currency.id));
      return { status: "imported", inserted };
    });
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
          gte(Rates.observedAt, input.from),
          lt(Rates.observedAt, input.to),
        ),
      )
      .orderBy(asc(Rates.observedAt))
      .limit(input.limit);
  }
}
