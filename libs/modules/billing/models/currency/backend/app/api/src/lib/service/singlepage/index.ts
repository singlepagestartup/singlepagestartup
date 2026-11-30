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

  refreshDueRates() {
    return this.rates.refreshDue(new Date());
  }

  rateHistory(input: Parameters<Repository["rateHistory"]>[0]) {
    return this.repository.rateHistory(input);
  }
}
