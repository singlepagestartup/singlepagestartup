import { z } from "zod";
import type { IRateSourceSettings } from "@sps/billing/models/currency/sdk/model";
import { createModules } from "@sps/billing/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/billing/models/currency/backend/repository/database";
import type { Repository } from "../../repository";
import { RateRefreshService } from "./rate-refresh";
import { SimulatedRateSource } from "./simulated-rate-source";
import type { ICurrencyRateSource } from "@sps/billing/models/currency/sdk/model/src/lib/rates";

function createRateSources(): ReadonlyMap<string, ICurrencyRateSource> {
  return new Map([["simulated", new SimulatedRateSource()]]);
}

@injectable()
@injectFromBase()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  declare repository: Repository;
  /** Startup may extend this registry for all manual and scheduled imports. */
  protected get rateSources(): ReadonlyMap<string, ICurrencyRateSource> {
    return this.appAssembly.getOrCreate(createRateSources);
  }

  private get rates() {
    return new RateRefreshService(this.repository, this.rateSources);
  }

  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  private checkRateProvider(provider: unknown) {
    if (provider === undefined || provider === null) {
      return;
    }
    if (
      typeof provider !== "string" ||
      !this.rateSources.has(provider.trim())
    ) {
      throw new Error("Validation error. Unknown currency rate provider");
    }
  }

  protected override insert(data: Record<string, unknown>) {
    this.checkRateProvider(data.rateProvider);
    return super.insert(data);
  }

  override async update(props: {
    id: string;
    data: Partial<typeof Table.$inferSelect>;
  }) {
    // Operators can stop a schedule after a Startup adapter is removed.
    if (props.data.rateFetchEnabled === false) {
      return super.update(props);
    }
    if (props.data.rateFetchEnabled && props.data.rateProvider === undefined) {
      const current = await this.findById({ id: props.id });
      this.checkRateProvider(current?.rateProvider);
    } else {
      this.checkRateProvider(props.data.rateProvider);
    }
    return super.update(props);
  }

  refreshRates(currencyId: string) {
    return this.rates.refresh(currencyId, new Date(), true);
  }

  private schedules(range?: { from: Date; to: Date }) {
    return new RateRefreshService(
      {
        dueRateCurrencyIds: (asOf) => this.repository.dueRateSourceIds(asOf),
        withRateRefresh: (id, asOf, manual, fetch) =>
          this.repository.withSourceRefresh(id, asOf, manual, fetch, range),
      },
      this.rateSources,
    );
  }

  ensurePair(
    input: Pick<IRateSourceSettings, "baseCurrencyId" | "quoteCurrencyId">,
  ) {
    if (input.baseCurrencyId === input.quoteCurrencyId) {
      throw new Error(
        "Validation error. Base and quote currencies must be different",
      );
    }
    return this.repository.ensurePair(input);
  }

  currencyPair(id: string) {
    return this.repository.currencyPair(id);
  }
  currencyPairs(baseCurrencyId?: string) {
    return this.repository.currencyPairs(baseCurrencyId);
  }
  listRateSources() {
    return this.repository.listRateSources();
  }
  rateSourcesForPair(pairId: string) {
    return this.repository.listRateSources(pairId);
  }
  dailyCandles(input: Parameters<Repository["dailyCandles"]>[0]) {
    const { from, to, limit } = input;
    const day = 86400000;
    if (
      !Number.isFinite(+from) ||
      !Number.isFinite(+to) ||
      +from % day ||
      +to % day ||
      to <= from ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 1000
    ) {
      throw new Error(
        "Validation error. Choose a UTC day range and a limit from 1 to 1000",
      );
    }
    return this.repository.dailyCandles(input);
  }
  async configureRateSource(data: IRateSourceSettings) {
    const input = z
      .object({
        baseCurrencyId: z.uuid(),
        quoteCurrencyId: z.uuid(),
        provider: z.string().trim().min(1).max(100),
        enabled: z.boolean().default(false),
        intervalSeconds: z
          .number()
          .int()
          .min(60)
          .max(2147483647)
          .default(86400),
      })
      .strict()
      .refine((input) => input.baseCurrencyId !== input.quoteCurrencyId)
      .parse(data);
    if (input.enabled) {
      this.checkRateProvider(input.provider);
    }
    return this.repository.configureRateSource(input);
  }
  refreshRateSource(id: string, range?: { from: Date; to: Date }) {
    return this.schedules(range).refresh(id, new Date(), true);
  }
  refreshDueRates() {
    return this.schedules().refreshDue(new Date());
  }

  rateHistory(input: Parameters<Repository["rateHistory"]>[0]) {
    return this.repository.rateHistory(input);
  }
}
