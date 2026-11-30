import { logger } from "@sps/backend-utils";
import type {
  ICurrencyRateRequest,
  ICurrencyRateSource,
} from "@sps/billing/models/currency/sdk/model/src/lib/rates";
import type { Repository } from "../../repository";

export class RateRefreshService {
  constructor(
    private readonly repository: Pick<
      Repository,
      "dueRateCurrencyIds" | "withRateRefresh"
    >,
    private readonly sources: ReadonlyMap<string, ICurrencyRateSource>,
  ) {}

  refresh(currencyId: string, asOf: Date, manual: boolean) {
    return this.repository.withRateRefresh(
      currencyId,
      asOf,
      manual,
      async (request: ICurrencyRateRequest) => {
        const source = this.sources.get(request.provider);
        if (!source) {
          throw new Error(
            "Configuration error. Unknown currency rate provider",
          );
        }
        const controller = new AbortController();
        let timer: ReturnType<typeof setTimeout> | undefined;
        try {
          const deadline = new Promise<never>((_, reject) => {
            timer = setTimeout(() => {
              const timeout = new Error("Currency rate provider timed out");
              controller.abort(timeout);
              reject(timeout);
            }, 10_000);
          });
          return await Promise.race([
            source.fetchRates(request, controller.signal),
            deadline,
          ]);
        } finally {
          clearTimeout(timer);
        }
      },
    );
  }

  async refreshDue(asOf: Date) {
    const ids = await this.repository.dueRateCurrencyIds(asOf);
    let processed = 0;
    let failed = 0;
    for (const id of ids) {
      try {
        const result = await this.refresh(id, asOf, false);
        if (result.status === "imported") {
          processed++;
        }
      } catch (error) {
        failed++;
        logger.error("Currency rate refresh failed", { currencyId: id }, error);
      }
    }
    return { processed, failed };
  }
}
