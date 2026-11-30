import Decimal from "decimal.js";
import { compileTariffFormula } from "@sps/backend-utils";
import type { Service as Products } from "@sps/ecommerce/models/product/backend/app/api/src/lib/service";
import type { Service as AttributeCurrencies } from "@sps/ecommerce/relations/attributes-to-billing-module-currencies/backend/app/api/src/lib/service";
import type { Service as ProductAttributes } from "@sps/ecommerce/relations/products-to-attributes/backend/app/api/src/lib/service";
import { WALLET_TOPUP_RATE_VARIANT } from "@sps/shared-utils";
import type { IProviderTerms } from "@sps/rbac/models/subject/sdk/model/src/lib/provider-connections";
import type { IOfferWorkTokenTariff } from "@sps/ecommerce/relations/stores-to-products/sdk/model";

const Money = Decimal.clone({ precision: 56 });
/** Read both sides of the operator's reference Token pack used for wallet top-ups. */
export class TokenTopupRate {
  constructor(
    private readonly ecommerce: {
      product: Pick<Products, "findByIdExtended">;
      productsToAttributes: Pick<ProductAttributes, "find">;
      attributesToBillingModuleCurrencies: Pick<AttributeCurrencies, "find">;
    },
  ) {}

  private static units(
    terms: Pick<IProviderTerms, "topupUsd" | "topupTokens" | "usdPerSps">,
  ) {
    if (terms.topupTokens && terms.topupUsd) {
      return { topup_tokens: terms.topupTokens, topup_usd: terms.topupUsd };
    }
    return { topup_tokens: "1", topup_usd: terms.usdPerSps };
  }

  static providerCost(
    usd: string,
    terms: Pick<IProviderTerms, "topupUsd" | "topupTokens" | "usdPerSps">,
  ) {
    const units = this.units(terms);
    return new Money(usd).times(units.topup_tokens).div(units.topup_usd);
  }

  static workCharge(
    usd: string,
    terms: Pick<
      IProviderTerms,
      | "topupTokens"
      | "topupUsd"
      | "usdPerSps"
      | "workMultiplier"
      | "workTokenTariff"
    >,
  ) {
    if (terms.workTokenTariff) {
      const tariff: IOfferWorkTokenTariff = JSON.parse(terms.workTokenTariff);
      return compileTariffFormula(tariff.formula).evaluate({
        ...tariff.inputs,
        ...this.units(terms),
        provider_usd: usd,
      });
    }
    // Direct provider agreements and pre-formula orders retain their captured terms.
    return this.providerCost(usd, terms).times(terms.workMultiplier);
  }

  async read(walletCurrencyId: string) {
    const references = await this.ecommerce.productsToAttributes.find({
      params: {
        filters: {
          and: [
            {
              column: "variant",
              method: "eq",
              value: WALLET_TOPUP_RATE_VARIANT,
            },
          ],
        },
      },
    });
    const currencyLinks = references.length
      ? await this.ecommerce.attributesToBillingModuleCurrencies.find({
          params: {
            filters: {
              and: [
                {
                  column: "attributeId",
                  method: "inArray",
                  value: references.map(({ attributeId }) => attributeId),
                },
                {
                  column: "billingModuleCurrencyId",
                  method: "eq",
                  value: walletCurrencyId,
                },
              ],
            },
          },
        })
      : [];
    const selectedIds = new Set(
      currencyLinks.map(({ attributeId }) => attributeId),
    );
    const selected = references.filter(({ attributeId }) =>
      selectedIds.has(attributeId),
    );
    if (selected.length !== 1) {
      throw new Error(
        "Configuration error. Select exactly one reference top-up attribute for the wallet currency",
      );
    }
    const product = await this.ecommerce.product.findByIdExtended({
      id: selected[0].productId,
    });
    const credits = (product.productsToAttributes ?? []).filter(
      ({ attribute }) =>
        attribute.attributeKeysToAttribute?.some(
          ({ attributeKey }) => attributeKey?.type === "topup",
        ) &&
        attribute.attributesToBillingModuleCurrencies?.some(
          ({ billingModuleCurrency }) =>
            billingModuleCurrency?.id === walletCurrencyId,
        ),
    );
    const [credit] = credits;
    if (
      credits.length !== 1 ||
      credit.attributeId !== selected[0].attributeId ||
      credit.variant !== WALLET_TOPUP_RATE_VARIANT
    ) {
      throw new Error(
        "Configuration error. The selected reference must be the product's only top-up amount in the wallet currency",
      );
    }
    const topupTokens = credit.attribute.number;
    const prices = (product.productsToAttributes ?? []).filter(
      ({ attribute }) =>
        attribute.attributeKeysToAttribute?.some(
          ({ attributeKey }) => attributeKey?.type === "price",
        ) &&
        attribute.attributesToBillingModuleCurrencies?.some(
          ({ billingModuleCurrency }) => billingModuleCurrency?.slug === "usd",
        ),
    );
    const topupUsd = prices.length === 1 && prices[0].attribute.number;
    const positive = (value: string) =>
      /^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(value) && new Money(value).gt(0);
    if (
      !topupUsd ||
      !topupTokens ||
      !positive(topupUsd) ||
      !positive(topupTokens)
    ) {
      throw new Error(
        "Configuration error. Provider pricing requires one positive USD price and a positive wallet credit on the reference product",
      );
    }
    return {
      topupProductId: product.id,
      topupUsd,
      topupTokens,
      usdPerSps: new Money(topupUsd)
        .div(topupTokens)
        .toDecimalPlaces(24)
        .toFixed(),
    };
  }
}
