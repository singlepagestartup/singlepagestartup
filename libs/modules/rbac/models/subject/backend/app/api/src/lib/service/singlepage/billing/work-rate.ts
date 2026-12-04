import Decimal from "decimal.js";
import { compileTariffFormula } from "@sps/backend-utils";
import type { IProviderTerms } from "@sps/rbac/models/subject/sdk/model/src/lib/provider-connections";
import type { IOfferWorkTariff } from "@sps/ecommerce/relations/stores-to-products/sdk/model";

const Money = Decimal.clone({ precision: 56 });

export class WorkRate {
  static requestCharge(usd: string, markupPercent: string) {
    return new Money(usd).times(new Money(markupPercent).div(100).plus(1));
  }

  static providerCost(usd: string) {
    return new Money(usd);
  }

  static workCharge(
    usd: string,
    terms: Pick<
      IProviderTerms,
      "workMultiplier" | "workTariff" | "settlementCurrency"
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
    return this.providerCost(usd).times(terms.workMultiplier);
  }
}
