import { randomUUID } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { inArray } from "drizzle-orm";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { Table as Currency } from "@sps/billing/models/currency/backend/repository/database";
import { Table as Rates } from "@sps/billing/relations/currencies-to-currencies/backend/repository/database";
import { Configuration } from "../configuration";
import { Repository } from "./index";

const repository = new Repository(new Configuration());
const tested: string[] = [];
const asOf = new Date("2026-04-04T00:00:00Z");
const before = new Date("2026-04-03T00:00:00Z");
const later = new Date("2026-04-05T00:00:00Z");

async function currency() {
  const row = await repository.insert({
    title: "Test",
    symbol: "T",
    slug: randomUUID(),
    adminTitle: "Rate import test",
  });
  tested.push(row.id);
  return row.id;
}

afterEach(async () => {
  const db = getDrizzle({});
  await db.delete(Rates).where(inArray(Rates.baseCurrencyId, tested));
  await db.delete(Currency).where(inArray(Currency.id, tested));
  tested.length = 0;
});

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
});

it("protects the quote configuration and preserves earlier rates on a provider change", async () => {
  const base = await currency();
  const quote = await currency();
  expect(await repository.dueRateCurrencyIds(asOf)).not.toContain(base);
  await expect(
    repository.updateFirstByField("id", base, { rateFetchEnabled: true }),
  ).rejects.toThrow("Choose a rate provider");
  await expect(
    repository.updateFirstByField("id", base, {
      rateQuoteCurrencyId: randomUUID(),
    }),
  ).rejects.toThrow("Quote currency does not exist");
  await repository.updateFirstByField("id", base, {
    rateProvider: "simulated",
    rateQuoteCurrencyId: quote,
    rateFetchEnabled: true,
  });
  await expect(repository.deleteFirstByField("id", quote)).rejects.toThrow(
    "configuration uses this quote",
  );
  const highPrecisionRate = "1.0000000000000000000000000003";
  const observation = { observedAt: asOf, rate: highPrecisionRate };
  const fetch = jest.fn(async () => [observation, observation]);
  await expect(
    repository.withRateRefresh(base, asOf, false, fetch),
  ).resolves.toEqual({ status: "imported", inserted: 1 });
  expect(fetch.mock.calls).toHaveLength(1);
  const history = {
    baseCurrencyId: base,
    quoteCurrencyId: quote,
    provider: "simulated",
    from: before,
    to: later,
    limit: 100,
  };
  await expect(repository.rateHistory(history)).resolves.toEqual([observation]);
  await repository.updateFirstByField("id", base, {
    rateFetchCheckpoint: null,
  });
  await expect(
    repository.withRateRefresh(base, asOf, false, fetch),
  ).resolves.toEqual({ status: "not-due", inserted: 0 });
  await repository.updateFirstByField("id", base, { rateProvider: "second" });
  expect(await repository.dueRateCurrencyIds(asOf)).toContain(base);
  await repository.withRateRefresh(base, asOf, false, async () => [
    { observedAt: asOf, rate: "2.5" },
  ]);
  await expect(repository.rateHistory(history)).resolves.toEqual([observation]);
  await expect(
    repository.rateHistory({ ...history, provider: "second" }),
  ).resolves.toEqual([{ observedAt: asOf, rate: "2.5" }]);
});

it("claims one import per currency and retries the same window after a provider failure", async () => {
  const base = await currency();
  const quote = await currency();
  await repository.updateFirstByField("id", base, {
    rateProvider: "simulated",
    rateQuoteCurrencyId: quote,
    rateFetchEnabled: true,
  });
  const held = Promise.withResolvers<void>();
  const entered = Promise.withResolvers<void>();
  const first = repository.withRateRefresh(base, asOf, false, async () => {
    entered.resolve();
    await held.promise;
    return [{ observedAt: asOf, rate: "0" }];
  });
  try {
    await entered.promise;
    await expect(
      repository.withRateRefresh(base, asOf, true, async () => []),
    ).resolves.toEqual({ status: "busy", inserted: 0 });
  } finally {
    held.resolve();
  }
  await expect(first).rejects.toThrow("Invalid currency rate observation");
  expect(await repository.dueRateCurrencyIds(asOf)).toContain(base);
  await expect(
    repository.withRateRefresh(base, asOf, false, async ({ from, to }) => {
      expect(from).toEqual(before);
      expect(to).toEqual(asOf);
      return [];
    }),
  ).resolves.toEqual({ status: "imported", inserted: 0 });
  expect(await repository.dueRateCurrencyIds(asOf)).not.toContain(base);
  expect(await repository.dueRateCurrencyIds(later)).toContain(base);
});

it("uses the edited polling interval and skips a disabled currency", async () => {
  const base = await currency();
  const quote = await currency();
  const fetch = jest.fn(async () => []);
  await repository.updateFirstByField("id", base, {
    rateFetchEnabled: true,
    rateQuoteCurrencyId: quote,
    rateProvider: "simulated",
    rateFetchIntervalSeconds: 86400,
  });
  await repository.withRateRefresh(base, asOf, false, fetch);
  const fiveMinutesLater = new Date(asOf.getTime() + 300_000);
  expect(await repository.dueRateCurrencyIds(fiveMinutesLater)).not.toContain(
    base,
  );
  await repository.updateFirstByField("id", base, {
    rateFetchIntervalSeconds: 300,
  });
  expect(await repository.dueRateCurrencyIds(fiveMinutesLater)).toContain(base);
  await repository.withRateRefresh(base, fiveMinutesLater, false, fetch);
  await repository.updateFirstByField("id", base, { rateFetchEnabled: false });
  expect(await repository.dueRateCurrencyIds(later)).not.toContain(base);
  await expect(
    repository.withRateRefresh(base, later, true, fetch),
  ).resolves.toEqual({
    status: "disabled",
    inserted: 0,
  });
  expect(fetch).toHaveBeenCalledTimes(2);
});

it("remaps the quote currency during seed without importing the source installation's cursor", async () => {
  const directory = await mkdtemp(join(tmpdir(), "billing-rate-seed-"));
  const baseId = randomUUID();
  const quoteId = randomUUID();
  const baseSlug = randomUUID();
  const quoteSlug = randomUUID();
  const configuration = new Configuration();
  configuration.repository.dump.directory = directory;
  const seed = new Repository(configuration);
  try {
    await writeFile(
      join(directory, "a-base.json"),
      JSON.stringify({
        id: baseId,
        title: "Test base",
        symbol: "B",
        slug: baseSlug,
        adminTitle: "Base",
        rateFetchEnabled: true,
        rateProvider: "simulated",
        rateQuoteCurrencyId: quoteId,
        rateFetchCheckpoint: {
          provider: "simulated",
          quoteCurrencyId: quoteId,
          through: asOf.toISOString(),
        },
      }),
    );
    await writeFile(
      join(directory, "z-quote.json"),
      JSON.stringify({
        id: quoteId,
        title: "Test quote",
        symbol: "Q",
        slug: quoteSlug,
        adminTitle: "Quote",
      }),
    );
    const result = await seed.seed();
    const actualBase = result.seeds.find(
      (record) => record.dump.id === baseId,
    )!.new;
    const actualQuote = result.seeds.find(
      (record) => record.dump.id === quoteId,
    )!.new;
    expect(actualQuote.id).not.toEqual(quoteId);
    expect(actualBase).toMatchObject({
      rateFetchEnabled: true,
      rateQuoteCurrencyId: actualQuote.id,
      rateFetchCheckpoint: null,
    });
  } finally {
    await rm(directory, { recursive: true, force: true });
    const db = getDrizzle({});
    await db
      .delete(Currency)
      .where(inArray(Currency.slug, [baseSlug, quoteSlug]));
  }
});
