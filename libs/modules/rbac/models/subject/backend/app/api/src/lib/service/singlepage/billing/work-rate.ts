import Decimal from "decimal.js";
import { compileTariffFormula } from "@sps/backend-utils";
import type { IProviderTerms } from "@sps/rbac/models/subject/sdk/model/src/lib/provider-connections";
import type { IOfferWorkTariff } from "@sps/ecommerce/relations/stores-to-products/sdk/model";

const Money = Decimal.clone({ precision: 56 });

export class WorkRate {
  static providerCost(
    usd: string,
    terms: Pick<IProviderTerms, "settlementCurrency" | "usdPerSps">,
  ) {
    if (terms.settlementCurrency === "usd") {
      return new Money(usd);
    }
    if (!terms.usdPerSps) {
      throw new Error(
        "Configuration error. The provider agreement has no settlement rate",
      );
    }
    return new Money(usd).div(terms.usdPerSps);
  }

  static workCharge(
    usd: string,
    terms: Pick<
      IProviderTerms,
      "settlementCurrency" | "usdPerSps" | "workMultiplier" | "workTariff"
    >,
  ) {
    if (terms.workTariff) {
      const tariff: IOfferWorkTariff = JSON.parse(terms.workTariff);
      return compileTariffFormula(tariff.formula).evaluate({
        ...tariff.inputs,
        provider_usd: usd,
      });
    }
    if (new Money(terms.workMultiplier).isZero()) {
      return new Money(0);
    }
    return this.providerCost(usd, terms).times(terms.workMultiplier);
  }
}
