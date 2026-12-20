/**
 * BDD Suite: visible work rates for a retail service.
 * Given: an offer, its published workflow and a USD usage tariff.
 * When: the buyer requests availability for the selected offer.
 * Then: the response gives the wallet rates for the published model selections.
 */
import {
  OPEN_AI_STAGE_TEXT_DEFAULT,
  OPEN_AI_STAGE_DECISION_MODEL,
} from "@sps/shared-utils";
import { ProviderConnections } from "../../provider-connections";
import { WorkRate } from "../../billing/work-rate";
import { Service } from "./index";
import {
  assertApprovedWorkRate,
  catalogFixedPriceLabel,
  catalogUsagePriceLabel,
} from "./utils";

const scope = { productId: "product", storeId: "store", offerId: "offer" };

function fixture(
  formulaPricing = false,
  currency = { slug: "usd", symbol: "$" },
) {
  const settings = {
    standalone: true,
    workPaymentMode: formulaPricing
      ? ("metered" as const)
      : ("fixed-result" as const),
  };
  const offers = [
    { id: scope.offerId, ...scope, variant: "default", settings },
  ];
  const definition = {
    initialStageId: "intake",
    stages: ["intake", "prepare"].map((id) => ({
      id,
      defaultAssigneeSubjectId: "employee",
      provider: {
        modelId: OPEN_AI_STAGE_TEXT_DEFAULT.modelId,
        reasoning: "medium",
      },
      operations: ["knowledge-search"],
    })),
  };
  const catalogTariff = {
    formula: "provider_usd * (1 + work_markup_percent / 100)",
    settlementCurrency: "usd" as const,
    formulaVersion: "2",
    reserveUsd: "2",
    currencyId: currency.slug,
    inputs: { work_markup_percent: formulaPricing ? "150" : "100" },
  };
  const credentialForDispatch = jest.fn();
  const subject = {
    findById: jest.fn().mockResolvedValue({ variant: "agent" }),
    module: {
      identity: {
        credentialForDispatch,
        outboundProvider: async () => ({ provider: "openai" }),
      },
      subjectsToIdentities: {
        providerConnection: jest.fn().mockResolvedValue({
          id: "binding",
          identityId: "identity",
          subjectId: "employee",
          active: true,
        }),
      },
      subjectsToEcommerceModuleStores: {
        find: jest.fn().mockResolvedValue([{ subjectId: "employee" }]),
      },
    },
    modules: {
      billing: {
        currency: {
          findById: jest.fn(async ({ id }) =>
            id === currency.slug ? { ...currency, id } : null,
          ),
        },
      },
      ecommerce: {
        product: {
          findById: jest
            .fn()
            .mockResolvedValue({ id: scope.productId, kind: "service" }),
        },
        storesToProductsToCrmModuleFunnels: {
          resolve: jest.fn(async ({ kind }) =>
            kind === "individual-service" ? { definition } : null,
          ),
        },
        storesToProducts: {
          offersForProduct: jest.fn().mockResolvedValue(offers),
          workPricing: jest
            .fn()
            .mockResolvedValue({ ...catalogTariff, mode: "metered" }),
        },
      },
    },
  };
  const providerConnections = new ProviderConnections(subject as never);
  return {
    definition,
    service: new Service({ ...subject, providerConnections } as never),
    offers,
    credentialForDispatch,
    catalogTariff,
    readTariff: subject.modules.ecommerce.storesToProducts.workPricing,
    providerConnections,
    connection: subject.module.subjectsToIdentities.providerConnection,
  };
}

it("uses the offer formula for live rates and keeps pinned settlement terms", async () => {
  const { service, catalogTariff, providerConnections, readTariff } =
    fixture(true);
  const first = await service.availability(scope);
  expect(first.workMetered).toBe(true);
  expect(first.workPaymentMode).toBe("metered");
  expect(first.workTariff?.rates).toContainEqual(
    expect.objectContaining({
      capability: "text",
      model: OPEN_AI_STAGE_TEXT_DEFAULT.modelId,
      input: "0.00002",
    }),
  );
  const customerPricing = {
    currencyId: "usd",
    workTariff: catalogTariff,
  };
  const funding =
    await providerConnections.serverWorkFundingTerms(customerPricing);
  const [terms] = await providerConnections.stageRates(
    scope.storeId,
    "employee",
    "text",
    funding,
  );
  expect(WorkRate.workCharge("0.08", terms).toFixed()).toBe("0.2");
  expect(WorkRate.providerCost("0.08").toFixed()).toBe("0.08");

  readTariff.mockResolvedValue({
    ...catalogTariff,
    mode: "metered",
    inputs: { work_markup_percent: "300" },
  });
  expect((await service.availability(scope)).workTariff?.rates).toContainEqual(
    expect.objectContaining({
      capability: "text",
      model: OPEN_AI_STAGE_TEXT_DEFAULT.modelId,
      input: "0.000032",
    }),
  );
  catalogTariff.inputs.work_markup_percent = "300";
  expect(WorkRate.workCharge("0.08", terms).toFixed()).toBe("0.2");
});

it.each([false, true])(
  "requires consent for the chosen model and actual dispatch terms (Product formula %s)",
  async (formula) => {
    const { providerConnections, catalogTariff } = fixture(formula);
    const funding = await providerConnections.serverWorkFundingTerms(
      formula ? { currencyId: "usd", workTariff: catalogTariff } : undefined,
    );
    const [rate] = await providerConnections.stageRates(
      scope.storeId,
      "employee",
      "text",
      funding,
    );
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

it("quotes the configured text, retrieval and decision rates in USD", async () => {
  const { service, credentialForDispatch } = fixture();
  await expect(service.availability(scope)).resolves.toEqual({
    consultation: false,
    order: true,
    workMetered: true,
    workPaymentMode: "metered",
    workTariff: {
      reserveUsd: "2",
      currency: { slug: "usd", symbol: "$" },
      rates: [
        {
          capability: "text",
          model: OPEN_AI_STAGE_TEXT_DEFAULT.modelId,
          input: "0.000016",
          cachedInput: "0.0000008",
          cacheWrite: "0.00002",
          output: "0.00008",
        },
        {
          capability: "embedding",
          model: "text-embedding-3-large",
          input: "0.00000026",
        },
        {
          capability: "decision",
          model: OPEN_AI_STAGE_DECISION_MODEL,
          input: "0.0000002",
          cachedInput: "0.00000002",
          cacheWrite: "0.00000025",
          output: "0",
        },
      ],
    },
  });
  expect(credentialForDispatch).not.toHaveBeenCalled();
});

it("quotes the models available in the active stages using a single offer tariff", async () => {
  const { service, definition } = fixture(true);
  Object.assign(definition.stages[1], { archived: true });
  Object.assign(definition.stages[1].provider, { modelId: "archived-model" });
  const availability = await service.availability(scope);
  expect(availability.order).toBe(true);
  expect(
    availability.workTariff?.rates.map(({ model }) => model),
  ).not.toContain("archived-model");
  expect(availability.workTariff?.reserveUsd).toBe("2");
});

it("withholds the rate when the offer or tariff cannot be used", async () => {
  const { service, readTariff } = fixture();
  await expect(
    service.availability({ ...scope, storeId: "different-store" }),
  ).resolves.toEqual({
    consultation: false,
    order: false,
  });
  readTariff.mockResolvedValue(undefined);
  await expect(service.availability(scope)).resolves.toEqual({
    consultation: false,
    order: false,
    workFundingRequired: true,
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
    currency: { slug: "usd", symbol: "$" },
    rates: [
      {
        capability: "text",
        model: "configured-model",
        input: "0.000008",
        output: "0.000040",
      },
    ],
  });
  expect(rate.ru).toContain("8 $");
  expect(rate.en).toContain("40 $ for output");
  const small = catalogUsagePriceLabel({
    currency: { slug: "usd", symbol: "$" },
    rates: [
      {
        capability: "text",
        model: "configured-model",
        input: "0.0002",
        output: "0",
      },
    ],
  });
  expect(small.en).toContain("200 $ for input and 0 $ for output");
  const fractional = {
    rates: [{ capability: "text" as const, model: "model", input: "0.00025" }],
  };
  expect(
    catalogUsagePriceLabel({ ...fractional, currency: ruble }).ru,
  ).toContain("250 ₽");
  expect(
    catalogUsagePriceLabel({
      ...fractional,
      currency: { slug: "rub", symbol: "" },
    }).en,
  ).toContain("250 RUB for input");
  expect(catalogUsagePriceLabel(fractional).en).toContain(
    "rates are unavailable",
  );
  expect(catalogUsagePriceLabel().en).toContain("rates are unavailable");
});

it("uses the current offer tariff for each execution and checks order ownership", async () => {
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
    paymentMode: "metered",
    workPricing: { ...catalogTariff, mode: "metered" },
  };
  const findByOrder = jest.fn().mockResolvedValue(order);
  const service = new Service({
    modules: {
      ecommerce: {
        order: {
          work: { findByOrder },
        },
      },
    },
  } as never);
  await expect(service.workFunding(task as never)).resolves.toEqual({
    payer: "customer",
    currencyId: "usd",
    reserveUsd: "2",
    workTariff: order.workPricing,
  });
  findByOrder.mockResolvedValue({
    ...order,
    workPricing: {
      ...order.workPricing,
      inputs: { work_markup_percent: "25" },
    },
  });
  await expect(service.workFunding(task as never)).resolves.toMatchObject({
    workTariff: { inputs: { work_markup_percent: "25" } },
  });
  findByOrder.mockResolvedValue({ ...order, customerId: "other-customer" });
  await expect(service.workFunding(task as never)).resolves.toBeUndefined();
  findByOrder.mockResolvedValue({ ...order, workPricing: undefined });
  await expect(service.workFunding(task as never)).rejects.toThrow(
    "store offer is missing its USD work tariff",
  );
});

it("checks the assigned agent before booking and rechecks under the offer lock", async () => {
  const { service, definition, readTariff, connection, credentialForDispatch } =
    fixture();
  const readEmployeeConnection = connection.getMockImplementation();
  connection.mockImplementation(async (subjectId) =>
    subjectId === "employee" ? readEmployeeConnection?.(subjectId) : undefined,
  );
  readTariff.mockResolvedValue({
    mode: "fixed-result",
    currencyId: "rub",
    price: "500",
  });
  await expect(service.availability(scope)).resolves.toMatchObject({
    order: true,
  });
  for (const stage of definition.stages) {
    stage.defaultAssigneeSubjectId = "replacement";
  }
  await expect(service.assertOrderFunding(scope)).rejects.toThrow(
    "service agent is unavailable",
  );
  await expect(service.availability(scope)).resolves.toEqual({
    consultation: false,
    order: false,
    workAgentUnavailable: true,
  });
  for (const stage of definition.stages) {
    stage.defaultAssigneeSubjectId = "employee";
  }
  await expect(service.assertOrderFunding(scope)).resolves.toBeUndefined();
  connection.mockResolvedValue(undefined);
  await expect(service.assertOrderFunding(scope)).rejects.toThrow(
    "service agent is unavailable",
  );
  await expect(service.availability(scope)).resolves.toEqual({
    consultation: false,
    order: false,
    workAgentUnavailable: true,
  });
  expect(credentialForDispatch).not.toHaveBeenCalled();
});

it("opens fixed-result orders when the store offer has accepted commercial terms", async () => {
  const { service, readTariff } = fixture();
  readTariff.mockResolvedValue(undefined);
  await expect(service.availability(scope)).resolves.toMatchObject({
    order: false,
    workFundingRequired: true,
  });
  await expect(service.assertOrderFunding(scope)).rejects.toThrow(
    "store offer work pricing",
  );
  readTariff.mockResolvedValue({
    mode: "fixed-result",
    currencyId: "rub",
    price: "500",
  });
  await expect(service.availability(scope)).resolves.toEqual({
    consultation: false,
    order: true,
    workPaymentMode: "fixed-result",
  });
  await expect(service.assertOrderFunding(scope)).resolves.toBeUndefined();
});
