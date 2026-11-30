import { createHash } from "node:crypto";
import type {
  ICurrencyRateObservation,
  ICurrencyRateRequest,
  ICurrencyRateSource,
} from "@sps/billing/models/currency/sdk/model/src/lib/rates";

/** Emits one synthetic observation per UTC hour, independent of poll frequency. */
export class SimulatedRateSource implements ICurrencyRateSource {
  async fetchRates(request: ICurrencyRateRequest) {
    const hourMs = 3_600_000;
    const firstHour = Math.floor(request.from.getTime() / hourMs) + 1;
    const lastHour = Math.floor(request.to.getTime() / hourMs);
    const observations: ICurrencyRateObservation[] = [];

    for (let hour = firstHour; hour <= lastHour; hour++) {
      const digest = createHash("sha256")
        .update(
          JSON.stringify([
            request.baseCurrencySlug,
            request.quoteCurrencySlug,
            hour,
          ]),
        )
        .digest();
      const whole = 80 + (digest[0] % 21);
      const fraction = String(digest[1] % 100).padStart(2, "0");
      observations.push({
        observedAt: new Date(hour * hourMs),
        rate: `${whole}.${fraction}`,
      });
    }
    return observations;
  }
}
