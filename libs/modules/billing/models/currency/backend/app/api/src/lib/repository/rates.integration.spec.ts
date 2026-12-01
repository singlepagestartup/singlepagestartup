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
import { Observation as Rates } from "@sps/billing/relations/currencies-to-currencies/backend/repository/database";
import { Configuration } from "../configuration";
import { Repository } from "./index";

import { api as currencySdk } from "@sps/billing/models/currency/sdk/server";
import {
  route,
  type ICurrencyRateRequest,
  type ICurrencyRateObservation,
} from "@sps/billing/models/currency/sdk/model";
import { Service } from "../service";
import { App } from "../app";
import { Controller } from "../controller";
import { ExceptionFilter } from "@sps/shared-backend-api";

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

it("registers one permanent pair for concurrent requests in either direction without scheduling a rate source", async () => {
  const baseCurrencyId = await currency();
  const quoteCurrencyId = await currency();
  const forward = { baseCurrencyId, quoteCurrencyId };
  const reverse = {
    baseCurrencyId: quoteCurrencyId,
    quoteCurrencyId: baseCurrencyId,
  };
  const [first, second] = await Promise.all([
    repository.ensurePair(forward),
    repository.ensurePair(reverse),
  ]);

  expect(second).toEqual(first);
  expect(await repository.currencyPairs(quoteCurrencyId)).toEqual([first]);
  expect(await repository.listRateSources(first.id)).toEqual([]);
  expect(await repository.ensurePair(reverse)).toEqual(first);
});

it("keeps inverse histories and independent sources on the same permanent pair, with UTC candles by price kind", async () => {
  const usd = await currency(),
    rub = await currency(),
    eur = await currency();
  const settings = {
    baseCurrencyId: usd,
    quoteCurrencyId: rub,
    provider: "simulated",
    enabled: true,
    intervalSeconds: 86400,
  };
  const source = await repository.configureRateSource(settings);
  const other = await repository.configureRateSource({
    ...settings,
    provider: "reference-feed",
    intervalSeconds: 300,
  });
  const inverse = await repository.configureRateSource({
    ...settings,
    baseCurrencyId: rub,
    quoteCurrencyId: usd,
    enabled: false,
  });
  const cross = await repository.configureRateSource({
    ...settings,
    quoteCurrencyId: eur,
    enabled: false,
  });
  expect(inverse.pairId).toBe(source.pairId);
  expect(cross.pairId).not.toBe(source.pairId);
  expect(await repository.dueRateSourceIds(asOf)).toEqual(
    expect.arrayContaining([source.id, other.id]),
  );
  const midnight = new Date("2026-04-04T00:00:00Z");
  const morning = new Date("2026-04-04T01:00:00Z");
  const evening = new Date("2026-04-04T20:00:00Z");
  const next = new Date("2026-04-05T00:00:00Z");
  await repository.withSourceRefresh(source.id, evening, true, async () => [
    { observedAt: morning, rate: "21.1234567890123456789" },
    { observedAt: evening, rate: "20.01" },
    { observedAt: morning, rate: "22", priceKind: "ask" },
    { observedAt: midnight, rate: "20.55" },
  ]);
  await repository.withSourceRefresh(source.id, next, true, async () => [
    { observedAt: next, rate: "30" },
  ]);
  await repository.withSourceRefresh(other.id, morning, true, async () => [
    { observedAt: morning, rate: "100" },
  ]);
  const query = {
    pairId: source.pairId,
    baseCurrencyId: usd,
    provider: "simulated",
    priceKind: "reference" as const,
    from: midnight,
    to: next,
    limit: 10,
  };
  expect(await repository.dailyCandles(query)).toEqual([
    {
      day: "2026-04-04",
      open: "20.55",
      high: "21.1234567890123456789",
      low: "20.01",
      close: "20.01",
      count: 3,
    },
  ]);
  expect(await repository.dailyCandles({ ...query, priceKind: "ask" })).toEqual(
    [
      {
        day: "2026-04-04",
        open: "22",
        high: "22",
        low: "22",
        close: "22",
        count: 1,
      },
    ],
  );
  expect(
    await repository.dailyCandles({ ...query, baseCurrencyId: rub }),
  ).toEqual([]);
  expect(
    await repository.rateHistory({
      baseCurrencyId: usd,
      quoteCurrencyId: rub,
      provider: "simulated",
      from: midnight,
      to: next,
      limit: 100,
    }),
  ).toHaveLength(3);
  const late = new Date("2026-04-04T22:00:00Z");
  const window = { from: midnight, to: late };
  await repository.withSourceRefresh(
    source.id,
    next,
    true,
    async () => [{ observedAt: late, rate: "30.5" }],
    window,
  );
  expect(await repository.dailyCandles(query)).toEqual([
    {
      day: "2026-04-04",
      open: "20.55",
      high: "30.5",
      low: "20.01",
      close: "30.5",
      count: 4,
    },
  ]);
  await expect(
    repository.withSourceRefresh(
      source.id,
      next,
      true,
      async () => [{ observedAt: late, rate: "31" }],
      window,
    ),
  ).rejects.toThrow("saved observation");
  const schedule = (await repository.listRateSources(source.pairId)).find(
    (row) => row.id === source.id,
  );
  expect(schedule?.through).toEqual(next);
});

it("continues the second pair after disabling the first and reads sparse, source-specific candles through the Currency SDK", async () => {
  const base = await currency();
  const quote = await currency();
  const otherQuote = await currency();
  const fixture = ["90", "93", "89", "92"].map((rate, hour) => ({
    observedAt: new Date(Date.UTC(2001, 0, 1, hour)),
    rate,
  }));
  const observations: ICurrencyRateObservation[] = [
    ...fixture,
    { observedAt: fixture[0].observedAt, priceKind: "bid", rate: "88" },
    { observedAt: fixture[0].observedAt, priceKind: "ask", rate: "94" },
    {
      observedAt: new Date("2001-01-03T00:00:00Z"),
      rate: "92.000000000000000001",
    },
  ];
  const feeds: string[] = [];
  const adapter = {
    async fetchRates(request: ICurrencyRateRequest) {
      feeds.push(request.quoteCurrencyId);
      if (request.from.getUTCFullYear() > 2001) {
        return [{ observedAt: request.to, rate: "100" }];
      }
      const series =
        request.provider === "second-feed"
          ? [{ observedAt: fixture[0].observedAt, rate: "97" }]
          : observations;
      return series.filter(
        (row) => row.observedAt > request.from && row.observedAt <= request.to,
      );
    },
  };
  class CurrencyWithFeeds extends Service {
    protected override get rateSources() {
      return new Map([
        ...super.rateSources,
        ["fixture-feed", adapter],
        ["second-feed", adapter],
      ]);
    }
  }
  const scheduled = new Set<string>();
  class FixtureRepository extends Repository {
    override async dueRateSourceIds(asOf: Date) {
      return (await super.dueRateSourceIds(asOf)).filter((id) =>
        scheduled.has(id),
      );
    }
  }
  const service = new CurrencyWithFeeds(
    new FixtureRepository(new Configuration()),
  );
  const settings = {
    baseCurrencyId: base,
    quoteCurrencyId: quote,
    provider: "fixture-feed",
    enabled: false,
    intervalSeconds: 86400,
  };
  const source = await service.configureRateSource(settings);
  const cross = {
    ...settings,
    quoteCurrencyId: otherQuote,
    intervalSeconds: 60,
  };
  const secondPair = await service.configureRateSource(cross);
  scheduled.add(source.id);
  scheduled.add(secondPair.id);
  await service.refreshDueRates();
  expect(feeds).toEqual([]);
  await service.configureRateSource({ ...settings, enabled: true });
  await service.refreshDueRates();
  expect(feeds).toEqual([quote]);
  const second = await service.configureRateSource({
    ...settings,
    provider: "second-feed",
    enabled: true,
  });
  scheduled.add(second.id);
  const range = {
    from: new Date("2000-12-31T23:59:59Z"),
    to: new Date("2001-01-03T00:00:00Z"),
  };
  expect((await service.refreshRateSource(source.id, range)).inserted).toBe(7);
  expect((await service.refreshRateSource(source.id, range)).inserted).toBe(0);
  await service.refreshRateSource(second.id, range);
  const old = (await service.rateSourcesForPair(source.pairId)).find(
    (row) => row.id === source.id,
  )!;
  await service.configureRateSource(settings);
  await service.configureRateSource({
    ...settings,
    provider: "second-feed",
    enabled: false,
  });
  await service.configureRateSource({ ...cross, enabled: true });
  feeds.length = 0;
  expect((await service.refreshRateSource(source.id)).status).toBe("disabled");
  await service.refreshDueRates();
  expect(feeds).toEqual([otherQuote]);
  expect(
    (await service.rateSourcesForPair(source.pairId)).find(
      (row) => row.id === source.id,
    )?.through,
  ).toEqual(old.through);

  const model = new App(
    new ExceptionFilter(),
    new Controller(service),
    new Configuration(),
  );
  model.useRoutes();
  const fetcher = jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (input, init) => {
      const url = new URL(String(input));
      return model.hono.request(
        url.pathname.slice(route.length) + url.search,
        init,
      );
    });
  const params = {
    pairId: source.pairId,
    provider: "fixture-feed",
    from: "2001-01-01T00:00:00Z",
    to: "2001-01-04T00:00:00Z",
  };
  const request = { id: base, host: "http://currency.test" };
  try {
    expect(
      await currencySdk.dailyCandles({
        ...request,
        params: { ...params, priceKind: "reference" },
      }),
    ).toEqual([
      {
        day: "2001-01-01",
        open: "90",
        high: "93",
        low: "89",
        close: "92",
        count: 4,
      },
      {
        day: "2001-01-03",
        open: "92.000000000000000001",
        high: "92.000000000000000001",
        low: "92.000000000000000001",
        close: "92.000000000000000001",
        count: 1,
      },
    ]);
    for (const [priceKind, expected] of [
      ["bid", "88"],
      ["ask", "94"],
    ] as const) {
      expect(
        await currencySdk.dailyCandles({
          ...request,
          params: { ...params, priceKind },
        }),
      ).toEqual([
        {
          day: "2001-01-01",
          open: expected,
          high: expected,
          low: expected,
          close: expected,
          count: 1,
        },
      ]);
    }
    const other = await currencySdk.dailyCandles({
      ...request,
      params: { ...params, provider: "second-feed", priceKind: "reference" },
    });
    expect(other.map((day) => day.close)).toEqual(["97"]);
    const history = await currencySdk.rateHistory({
      ...request,
      params: {
        quoteCurrencyId: quote,
        provider: settings.provider,
        from: params.from,
        to: "2001-01-03T00:00:00Z",
      },
    });
    expect(history.map((point) => point.rate)).toEqual([
      "90",
      "93",
      "89",
      "92",
    ]);
  } finally {
    fetcher.mockRestore();
  }
});
