import { logger } from "@sps/backend-utils";
import type {
  ICurrencyRateObservation,
  ICurrencyRateRequest,
} from "@sps/billing/models/currency/sdk/model/src/lib/rates";
import { RateRefreshService } from "./rate-refresh";
import { SimulatedRateSource } from "./simulated-rate-source";

const request: ICurrencyRateRequest = {
  baseCurrencyId: "0122f501-5cc8-4ee2-8b09-68cb79d3184b",
  quoteCurrencyId: "9122f501-5cc8-4ee2-8b09-68cb79d3184b",
  baseCurrencySlug: "usd",
  quoteCurrencySlug: "eur",
  provider: "simulated",
  from: new Date("2025-03-19T23:59:59Z"),
  to: new Date("2025-03-20T01:00:00Z"),
  intervalSeconds: 86400,
};

it("replays the same UTC observations when the poll frequency or window changes", async () => {
  const source = new SimulatedRateSource();
  const observations = await source.fetchRates(request);
  expect(
    observations.map((observation) => observation.observedAt.toISOString()),
  ).toEqual(["2025-03-20T00:00:00.000Z", "2025-03-20T01:00:00.000Z"]);
  const later = await source.fetchRates({
    ...request,
    intervalSeconds: 60,
    from: observations[0].observedAt,
  });
  expect(later).toEqual(observations.slice(1));
  expect(await source.fetchRates({ ...request, from: request.to })).toEqual([]);
  expect(observations.every(({ rate }) => /^\d+\.\d{2}$/.test(rate))).toBe(
    true,
  );
});

it("uses the adapter selected by the currency and keeps processing other due currencies after a failure", async () => {
  const log = jest.spyOn(logger, "error").mockImplementation(() => {});
  const source = { fetchRates: jest.fn().mockResolvedValue([]) };
  const fetchCalls: boolean[] = [];
  const repository = {
    dueRateCurrencyIds: jest.fn(async () => ["unknown", "configured"]),
    withRateRefresh: jest.fn(
      async (
        id: string,
        _asOf: Date,
        manual: boolean,
        fetch: (
          input: ICurrencyRateRequest,
        ) => Promise<ICurrencyRateObservation[]>,
      ) => {
        fetchCalls.push(manual);
        const points = await fetch({ ...request, provider: id });
        return { status: "imported" as const, inserted: points.length };
      },
    ),
  };
  try {
    const service = new RateRefreshService(
      repository,
      new Map([["configured", source]]),
    );
    const result = await service.refreshDue(request.to);
    expect(result).toEqual({ processed: 1, failed: 1 });
    expect(repository.dueRateCurrencyIds).toHaveBeenCalledWith(request.to);
    expect(source.fetchRates).toHaveBeenCalledTimes(1);
    expect(source.fetchRates).toHaveBeenCalledWith(
      {
        ...request,
        provider: "configured",
      },
      expect.any(AbortSignal),
    );
    await expect(service.refresh("unknown", request.to, true)).rejects.toThrow(
      "Unknown currency rate provider",
    );
    expect(fetchCalls).toEqual([false, false, true]);
  } finally {
    log.mockRestore();
  }
});

it("resolves a Startup provider for manual and scheduled refreshes on a scoped Currency service", async () => {
  const { Service } = await import("../startup");
  const source = {
    fetchRates: jest
      .fn()
      .mockResolvedValue([{ observedAt: request.to, rate: "2.75" }]),
  };

  class ProjectCurrencyService extends Service {
    protected override get rateSources() {
      return new Map([...super.rateSources, ["project", source]]);
    }
  }

  const repository = {
    dueRateCurrencyIds: jest.fn(async () => [request.baseCurrencyId]),
    withRateRefresh: jest.fn(
      async (
        _id: string,
        _asOf: Date,
        _manual: boolean,
        fetch: (
          input: ICurrencyRateRequest,
        ) => Promise<ICurrencyRateObservation[]>,
      ) => {
        const points = await fetch({ ...request, provider: "project" });
        return { status: "imported" as const, inserted: points.length };
      },
    ),
  };
  const initial = new ProjectCurrencyService({} as never);
  const service = initial.withRepository({
    ...repository,
    dueRateSourceIds: repository.dueRateCurrencyIds,
    withSourceRefresh: repository.withRateRefresh,
  } as never);
  await expect(service.refreshRates(request.baseCurrencyId)).resolves.toEqual({
    status: "imported",
    inserted: 1,
  });
  await expect(service.refreshDueRates()).resolves.toEqual({
    processed: 1,
    failed: 0,
  });
  expect(source.fetchRates).toHaveBeenCalledTimes(2);
  expect(repository.withRateRefresh.mock.calls.map((call) => call[2])).toEqual([
    true,
    false,
  ]);
});

it("rejects unregistered providers before creating or enabling a currency", async () => {
  const { Service } = await import("../startup");
  const repository = {
    insert: jest.fn().mockResolvedValue({}),
    updateFirstByField: jest.fn().mockResolvedValue({}),
    findFirstByField: jest.fn().mockResolvedValue({ rateProvider: "removed" }),
  };
  const service = new Service(repository as never);
  await expect(
    service.create({ data: { rateProvider: "typo" } }),
  ).rejects.toThrow("Unknown currency rate provider");
  await expect(
    service.update({
      id: request.baseCurrencyId,
      data: { rateFetchEnabled: true },
    }),
  ).rejects.toThrow("Unknown currency rate provider");
  expect(repository.insert).not.toHaveBeenCalled();
  expect(repository.updateFirstByField).not.toHaveBeenCalled();
  await service.update({
    id: request.baseCurrencyId,
    data: { rateProvider: "removed", rateFetchEnabled: false },
  });
  expect(repository.updateFirstByField).toHaveBeenCalledTimes(1);
  await service.create({ data: { rateProvider: "simulated" } });
  expect(repository.insert).toHaveBeenCalledWith({ rateProvider: "simulated" });
});

it("aborts an unresponsive adapter and releases its pending import", async () => {
  jest.useFakeTimers();
  try {
    let signal: AbortSignal | undefined;
    const source = {
      fetchRates: (_request: ICurrencyRateRequest, incoming?: AbortSignal) => {
        signal = incoming;
        return new Promise<ICurrencyRateObservation[]>(() => {});
      },
    };
    const repository = {
      dueRateCurrencyIds: jest.fn(),
      withRateRefresh: jest.fn(
        async (
          _id: string,
          _asOf: Date,
          _manual: boolean,
          fetch: (
            input: ICurrencyRateRequest,
          ) => Promise<ICurrencyRateObservation[]>,
        ) => {
          await fetch(request);
          return { status: "imported" as const, inserted: 0 };
        },
      ),
    };
    const service = new RateRefreshService(
      repository,
      new Map([["simulated", source]]),
    );
    const completion = expect(
      service.refresh(request.baseCurrencyId, request.to, true),
    ).rejects.toThrow("timed out");
    await jest.advanceTimersByTimeAsync(10_000);
    await completion;
    expect(signal?.aborted).toBe(true);
  } finally {
    jest.useRealTimers();
  }
});
