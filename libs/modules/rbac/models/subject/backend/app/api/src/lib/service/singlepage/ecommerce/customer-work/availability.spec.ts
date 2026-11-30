import { catalogFixedPriceLabel, catalogUsagePriceLabel } from "./utils";
/**
 * BDD Suite: visible work rates for a retail service.
 * Given: an offer, its published workflow and a reference wallet top-up pack.
 * When: the buyer requests availability for the selected offer.
 * Then: the response gives the wallet rates for the published model selections.
 */
import { OPEN_AI_STAGE_TEXT_DEFAULT } from "@sps/shared-utils";
import { ProviderConnections } from "../../provider-connections";
import { TokenTopupRate } from "../../billing/token-topup-rate";
import { Service } from "./index";
import { assertApprovedWorkRate } from "./utils";

const scope = { productId: "product", storeId: "store", offerId: "offer" };
const pricingFallback = { currencyId: "token", orderFormula: true };

function fixture(
  formulaPricing = false,
  currency = { slug: "token", symbol: "T" },
) {
  const pricing = { currencyId: currency.slug };
  const settings = {
    standalone: true,
    requiresResultAcceptance: !formulaPricing,
  };
  const offers = [
    { id: scope.offerId, ...scope, variant: "default", settings },
  ];
  const definition = {
    initialStageId: "intake",
    stages: ["intake", "prepare"].map((id) => ({
      id,
      provider: {
        modelId: OPEN_AI_STAGE_TEXT_DEFAULT.modelId,
        reasoning: "medium",
      },
      workFunding: {
        payer: "customer",
        ...pricing,
        orderFormula: true,
      },
      operations: ["knowledge-search"],
      resultPricing:
        !formulaPricing && id === "prepare"
          ? { kind: "work-tokens" }
          : undefined,
    })),
  };
  const attribute = (type: string, slug: string, amount: string) => ({
    variant: type === "topup" ? "wallet-topup-rate" : "default",
    attributeId: type,
    attribute: {
      number: amount,
      attributeKeysToAttribute: [{ attributeKey: { type } }],
      attributesToBillingModuleCurrencies: [
        { billingModuleCurrency: { id: slug, slug } },
      ],
    },
  });
  const topup = jest.fn().mockResolvedValue({
    id: "reference-pack",
    productsToAttributes: [
      attribute("price", "usd", "2"),
      attribute("topup", currency.slug, "1000"),
    ],
  });
  const catalogTariff = {
    formula:
      "provider_usd * topup_tokens / topup_usd * work_markup_percent / 100",
    formulaVersion: "2",
    currencyId: currency.slug,
    inputs: { work_markup_percent: formulaPricing ? "250" : "200" },
  };
  const subject = {
    modules: {
      billing: {
        currency: {
          findById: jest.fn(async ({ id }) =>
            id === currency.slug ? { ...currency, id } : null,
          ),
        },
      },
      ecommerce: {
        productsToAttributes: {
          find: jest
            .fn()
            .mockResolvedValue([
              { productId: "reference-pack", attributeId: "topup" },
            ]),
        },
        attributesToBillingModuleCurrencies: {
          find: jest.fn().mockResolvedValue([{ attributeId: "topup" }]),
        },
        product: {
          findById: jest
            .fn()
            .mockResolvedValue({ id: scope.productId, kind: "service" }),
          findByIdExtended: topup,
        },
        storesToProducts: {
          offersForProduct: jest.fn().mockResolvedValue(offers),
          workTokenTariff: jest.fn().mockResolvedValue(catalogTariff),
        },
      },
      crm: {
        funnel: {
          resolve: jest.fn(async ({ kind }) =>
            kind === "individual-service" ? { definition } : null,
          ),
        },
      },
    },
  };
  const vault = { read: jest.fn() };
  const providerConnections = new ProviderConnections(
    subject as never,
    vault as never,
  );
  return {
    definition,
    service: new Service({ ...subject, providerConnections } as never),
    offers,
    topup,
    vault,
    catalogTariff,
    readTariff: subject.modules.ecommerce.storesToProducts.workTokenTariff,
    providerConnections,
  };
}

it("uses the offer formula for live rates and keeps pinned settlement terms", async () => {
  const { service, catalogTariff, providerConnections } = fixture(true);
  const first = await service.availability(scope);
  expect(first.workMetered).toBe(true);
  expect(first.payAfterAcceptance).toBe(false);
  expect(first.workTokenTariff?.rates[0].input).toBe("0.01");
  const customerPricing = {
    currencyId: "token",
    workTokenTariff: catalogTariff,
  };
  const funding =
    await providerConnections.serverWorkFundingTerms(customerPricing);
  const terms = await providerConnections.serverWorkRate("text", funding);
  expect(TokenTopupRate.workCharge("0.08", terms).toFixed()).toBe("100");
  expect(TokenTopupRate.providerCost("0.08", terms).toFixed()).toBe("40");

  catalogTariff.inputs.work_markup_percent = "400";
  expect(
    (await service.availability(scope)).workTokenTariff?.rates[0].input,
  ).toBe("0.016");
  expect(TokenTopupRate.workCharge("0.08", terms).toFixed()).toBe("100");
});

it.each([false, true])(
  "requires consent for the chosen model and actual dispatch terms (Product formula %s)",
  async (formula) => {
    const { providerConnections, catalogTariff } = fixture(formula);
    const funding = await providerConnections.serverWorkFundingTerms(
      formula
        ? { currencyId: "token", workTokenTariff: catalogTariff }
        : undefined,
    );
    const rate = await providerConnections.serverWorkRate("text", funding);
    expect(() =>
      assertApprovedWorkRate([rate], "text", {
        model: rate.model,
        provider: rate.provider,
        terms: rate,
      }),
    ).not.toThrow();
    expect(() =>
      assertApprovedWorkRate([rate], "text", {
        model: "unapproved",
        provider: rate.provider,
        terms: rate,
      }),
    ).toThrow("approve the current stage rate");
    expect(() =>
      assertApprovedWorkRate([rate], "text", {
        model: rate.model,
        provider: rate.provider,
        terms: {
          ...rate,
          outputUsdPerMillion: "1000",
        },
      }),
    ).toThrow("approve the current stage rate");
  },
);

it("converts the configured model and retrieval rates using the actual wallet pack", async () => {
  const { service, topup, vault } = fixture();
  await expect(service.availability(scope)).resolves.toEqual({
    consultation: false,
    order: true,
    payAfterAcceptance: false,
    workMetered: true,
    workTokenTariff: {
      currency: { slug: "token", symbol: "T" },
      rates: [
        {
          capability: "text",
          model: OPEN_AI_STAGE_TEXT_DEFAULT.modelId,
          input: "0.008",
          cachedInput: "0.0004",
          cacheWrite: "0.01",
          output: "0.04",
        },
        {
          capability: "embedding",
          model: "text-embedding-3-large",
          input: "0.00013",
        },
      ],
    },
  });
  expect(topup).toHaveBeenCalledTimes(1);
  expect(vault.read).not.toHaveBeenCalled();
});

it("uses the currency credited by the reference pack for the storefront rate", async () => {
  const currency = { slug: "rub", symbol: "₽" };
  const { service } = fixture(true, currency);
  const { workTokenTariff: tariff } = await service.availability(scope);
  expect(tariff?.currency).toEqual(currency);
  expect(tariff?.rates[0].input).toBe("0.01");
  expect(catalogUsagePriceLabel(tariff).ru).toContain("10 ₽");
});

it("quotes only the customer-funded model in a workflow with a store-funded stage", async () => {
  const { service, definition } = fixture(true);
  const storeFunding = {
    payerSubjectId: "store-owner",
    currencyId: "token",
    maxStageAmount: "100",
    maxRunAmount: "10",
  };
  Object.assign(definition.stages[1], { workFunding: storeFunding });
  Object.assign(definition.stages[1].provider, { modelId: "store-only-model" });
  const availability = await service.availability(scope);
  expect(availability.order).toBe(true);
  expect(availability.workTokenTariff?.rates.length).toBeGreaterThan(0);
  expect(
    availability.workTokenTariff?.rates.map(({ model }) => model),
  ).not.toContain("store-only-model");
  Object.assign(definition.stages[0], { workFunding: storeFunding });
  await expect(service.availability(scope)).resolves.toMatchObject({
    order: false,
  });
});

it("withholds the rate when the offer, workflow or reference pack cannot be used", async () => {
  const { service, definition, readTariff, topup } = fixture();
  await expect(
    service.availability({ ...scope, storeId: "different-store" }),
  ).resolves.toEqual({
    consultation: false,
    order: false,
    payAfterAcceptance: false,
  });
  expect(topup).not.toHaveBeenCalled();

  definition.stages[1].workFunding = {
    ...pricingFallback,
    payer: "customer",
    currencyId: "other-wallet",
  };
  const invalidWorkflow = await service.availability(scope);
  expect(invalidWorkflow.workTokenTariff).toBeUndefined();
  expect(topup).not.toHaveBeenCalled();

  definition.stages[1].workFunding.currencyId = "token";
  topup.mockResolvedValue({ id: "empty-pack" });
  const missingPrice = await service.availability(scope);
  expect(missingPrice.workTokenTariff).toBeUndefined();

  readTariff.mockResolvedValue(undefined);
  await expect(service.availability(scope)).resolves.toMatchObject({
    order: false,
    payAfterAcceptance: false,
  });
  for (const stage of definition.stages)
    stage.workFunding = {
      payer: "customer",
      multiplier: "0",
      currencyId: "token",
    } as typeof stage.workFunding;
  await expect(service.availability(scope)).resolves.toEqual({
    consultation: false,
    order: true,
    payAfterAcceptance: true,
  });
});

it("describes only complete quotes and actual per-token rates in the storefront", () => {
  const ruble = { slug: "rub", symbol: "₽", title: "Russian ruble" };
  expect(
    catalogFixedPriceLabel([
      { currency: ruble, quote: { amount: "19.50", issues: [] } },
      {
        currency: ruble,
        quote: { amount: "2000", issues: ["Incomplete quote"] },
      },
      { currency: ruble, quote: { amount: null, issues: [] } },
    ]),
  ).toEqual({ ru: "19,5 ₽", en: "19.5 ₽" });
  expect(
    catalogFixedPriceLabel([
      {
        currency: { slug: "token", symbol: "SPS", title: "Token" },
        quote: { amount: "19.50", issues: [] },
      },
    ]),
  ).toEqual({ ru: "≈ 20 SPS", en: "≈ 20 SPS" });
  const rate = catalogUsagePriceLabel({
    currency: { slug: "token", symbol: "T" },
    rates: [
      {
        capability: "text",
        model: "configured-model",
        input: "0.0125",
        output: "0.0625",
      },
    ],
  });
  expect(rate.ru).toContain("≈ 13 T");
  expect(rate.en).toContain("≈ 63 T for output");
  const small = catalogUsagePriceLabel({
    currency: { slug: "token", symbol: "T" },
    rates: [
      {
        capability: "text",
        model: "configured-model",
        input: "0.0002",
        output: "0",
      },
    ],
  });
  expect(small.en).toContain("< 1 T for input and 0 T for output");
  const fractional = {
    rates: [{ capability: "text" as const, model: "model", input: "0.00025" }],
  };
  expect(
    catalogUsagePriceLabel({ ...fractional, currency: ruble }).ru,
  ).toContain("0,25 ₽");
  expect(
    catalogUsagePriceLabel({
      ...fractional,
      currency: { slug: "rub", symbol: "" },
    }).en,
  ).toContain("0.25 RUB for input");
  expect(catalogUsagePriceLabel(fractional).en).toContain(
    "rates are unavailable",
  );
  expect(catalogUsagePriceLabel().en).toContain("rates are unavailable");
});

it("uses the captured offer formula after a stage-rate edit and retains prior orders without a formula", async () => {
  const { catalogTariff } = fixture();
  const task = {
    id: "task",
    orderId: "order",
    storeId: "store",
    customerId: "customer",
  };
  const order = {
    taskId: task.id,
    storeId: task.storeId,
    customerId: task.customerId,
    paymentMode: "tokens",
    workTokenTariff: catalogTariff,
  };
  const findByOrder = jest.fn().mockResolvedValue(order);
  const service = new Service({
    modules: { ecommerce: { order: { work: { findByOrder } } } },
  } as never);
  const oldStage = {
    payer: "customer" as const,
    currencyId: "token",
    multiplier: "8",
  };
  const effective = await service.effectiveWorkFunding(task as never, oldStage);
  expect(effective).toMatchObject({
    orderFormula: true,
    workTokenTariff: catalogTariff,
  });
  expect(effective?.multiplier).toBeUndefined();
  const free = { ...oldStage, multiplier: "0" };
  await expect(
    service.effectiveWorkFunding(task as never, free),
  ).resolves.toEqual(free);
  await expect(
    service.effectiveWorkFunding(task as never, {
      ...oldStage,
      currencyId: "different",
    }),
  ).rejects.toThrow("agreed work tariff");
  findByOrder.mockResolvedValue({
    ...order,
    paymentMode: "work-tokens",
    workTokenTariff: undefined,
  });
  await expect(
    service.effectiveWorkFunding(task as never, oldStage),
  ).resolves.toEqual(oldStage);
});
