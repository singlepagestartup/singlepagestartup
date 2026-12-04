import { Service as EcommerceOrderWork } from "@sps/ecommerce/models/order/backend/app/api/src/lib/service/singlepage/work";
import { catalogFixedPriceLabel, catalogUsagePriceLabel } from "./utils";
/**
 * BDD Suite: visible work rates for a retail service.
 * Given: an offer, its published workflow and a USD usage tariff.
 * When: the buyer requests availability for the selected offer.
 * Then: the response gives the wallet rates for the published model selections.
 */
import { OPEN_AI_STAGE_TEXT_DEFAULT } from "@sps/shared-utils";
import type { IStageWorkFunding } from "@sps/crm/models/stage/sdk/model";
import type { IModel as CrmTaskEvent } from "@sps/crm/relations/tasks-to-stages/sdk/model";
import {
  AI_EXECUTION_ACTION_VARIANT,
  AI_EXECUTION_ACTION_VERSION,
  parseAiExecutionActionPayload,
  type IAiExecutionActionPayload,
} from "@sps/rbac/models/subject/sdk/model/src/lib/ai-execution-action";
import { ProviderConnections } from "../../provider-connections";
import { WorkRate } from "../../billing/work-rate";
import { Service } from "./index";
import { assertApprovedWorkRate } from "./utils";

const scope = { productId: "product", storeId: "store", offerId: "offer" };
const pricingFallback = { currencyId: "usd", orderFormula: true } as const;

function fixture(
  formulaPricing = false,
  currency = { slug: "usd", symbol: "$" },
) {
  const pricing: IStageWorkFunding = {
    currencyId: currency.slug,
    payer: "customer",
    orderFormula: true,
  };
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
      workFunding: { ...pricing },
      operations: ["knowledge-search"],
      resultPricing:
        !formulaPricing && id === "prepare" ? { kind: "metered" } : undefined,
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
        product: {
          findById: jest
            .fn()
            .mockResolvedValue({ id: scope.productId, kind: "service" }),
        },
        storesToProducts: {
          offersForProduct: jest.fn().mockResolvedValue(offers),
          workTariff: jest.fn().mockResolvedValue(catalogTariff),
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
    vault,
    catalogTariff,
    readTariff: subject.modules.ecommerce.storesToProducts.workTariff,
    providerConnections,
  };
}

it("uses the offer formula for live rates and keeps pinned settlement terms", async () => {
  const { service, catalogTariff, providerConnections } = fixture(true);
  const first = await service.availability(scope);
  expect(first.workMetered).toBe(true);
  expect(first.payAfterAcceptance).toBe(false);
  expect(first.workTariff?.rates[0].input).toBe("0.00002");
  const customerPricing = {
    currencyId: "usd",
    workTariff: catalogTariff,
  };
  const funding =
    await providerConnections.serverWorkFundingTerms(customerPricing);
  const terms = await providerConnections.serverWorkRate("text", funding);
  expect(WorkRate.workCharge("0.08", terms).toFixed()).toBe("0.2");
  expect(WorkRate.providerCost("0.08").toFixed()).toBe("0.08");

  catalogTariff.inputs.work_markup_percent = "300";
  expect((await service.availability(scope)).workTariff?.rates[0].input).toBe(
    "0.000032",
  );
  expect(WorkRate.workCharge("0.08", terms).toFixed()).toBe("0.2");
});

it.each([false, true])(
  "requires consent for the chosen model and actual dispatch terms (Product formula %s)",
  async (formula) => {
    const { providerConnections, catalogTariff } = fixture(formula);
    const funding = await providerConnections.serverWorkFundingTerms(
      formula ? { currencyId: "usd", workTariff: catalogTariff } : undefined,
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

it("quotes the configured model and retrieval rates in USD", async () => {
  const { service, vault } = fixture();
  await expect(service.availability(scope)).resolves.toEqual({
    consultation: false,
    order: true,
    payAfterAcceptance: false,
    workMetered: true,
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
      ],
    },
  });
  expect(vault.read).not.toHaveBeenCalled();
});

it("quotes only the customer-funded model in a workflow with a store-funded stage", async () => {
  const { service, definition } = fixture(true);
  const storeFunding = {
    payerSubjectId: "store-owner",
    currencyId: "usd",
    maxStageAmount: "100",
    maxRunAmount: "10",
  };
  Object.assign(definition.stages[1], { workFunding: storeFunding });
  Object.assign(definition.stages[1].provider, { modelId: "store-only-model" });
  const availability = await service.availability(scope);
  expect(availability.order).toBe(true);
  expect(availability.workTariff?.rates.length).toBeGreaterThan(0);
  expect(
    availability.workTariff?.rates.map(({ model }) => model),
  ).not.toContain("store-only-model");
  Object.assign(definition.stages[0], { workFunding: storeFunding });
  await expect(service.availability(scope)).resolves.toMatchObject({
    order: false,
  });
});

it("withholds the rate when the offer or workflow cannot be used", async () => {
  const { service, definition, readTariff } = fixture();
  await expect(
    service.availability({ ...scope, storeId: "different-store" }),
  ).resolves.toEqual({
    consultation: false,
    order: false,
    payAfterAcceptance: false,
  });

  definition.stages[1].workFunding = {
    ...pricingFallback,
    payer: "customer",
    currencyId: "other-wallet",
  };
  const invalidWorkflow = await service.availability(scope);
  expect(invalidWorkflow.workTariff).toBeUndefined();

  definition.stages[1].workFunding.currencyId = "usd";
  readTariff.mockResolvedValue(undefined);
  await expect(service.availability(scope)).resolves.toMatchObject({
    order: false,
    payAfterAcceptance: false,
  });
  for (const stage of definition.stages) {
    stage.workFunding = {
      payer: "customer",
      multiplier: "0",
      currencyId: "usd",
    };
  }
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

it("uses the accepted reserve and markup after a stage-rate edit", async () => {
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
    workTariff: catalogTariff,
  };
  const findByOrder = jest.fn().mockResolvedValue(order);
  const service = new Service({
    modules: {
      ecommerce: {
        order: {
          work: { tariff: EcommerceOrderWork.prototype.tariff, findByOrder },
        },
      },
    },
  } as never);
  const oldStage = {
    payer: "customer" as const,
    currencyId: "usd",
    multiplier: "8",
  };
  const effective = await service.effectiveWorkFunding(task as never, oldStage);
  expect(effective).toMatchObject({
    orderFormula: true,
    workTariff: catalogTariff,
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
  ).rejects.toThrow("agreed USD work reserve");
  findByOrder.mockResolvedValue({
    ...order,
    paymentMode: "metered",
    workTariff: undefined,
  });
  await expect(
    service.effectiveWorkFunding(task as never, oldStage),
  ).resolves.toEqual(oldStage);
});

it("pauses model-dependent fixed orders until the store funds the stage, including an uncapped USD agreement", async () => {
  const { service, definition, readTariff } = fixture();
  readTariff.mockResolvedValue(undefined);
  for (const stage of definition.stages)
    Object.assign(stage, {
      actions: [],
      output: "pdf",
      defaultAssigneeSubjectId: "expert",
      workFunding: {
        payer: "customer",
        multiplier: "0",
        currencyId: "token",
        maxRunAmount: "0",
      },
    });
  await expect(service.availability(scope)).resolves.toMatchObject({
    order: false,
    workFundingRequired: true,
  });
  await expect(service.assertOrderFunding(scope)).rejects.toThrow(
    "Set up USD funding",
  );
  for (const stage of definition.stages)
    Object.assign(stage, {
      workFunding: { payerSubjectId: "owner", currencyId: "usd" },
    });
  await expect(service.availability(scope)).resolves.toEqual({
    consultation: false,
    order: true,
    payAfterAcceptance: true,
  });
  await expect(service.assertOrderFunding(scope)).resolves.toBeUndefined();
});

it("uses one persistent funding-delay message per event for fixed and metered orders", async () => {
  const scope = {
    storeId: "store",
    taskId: "task",
    eventId: "event",
    assignmentRevision: 3,
    assigneeId: "expert",
  };
  const task = {
    id: scope.taskId,
    orderId: "order",
    stageId: "file",
    assigneeId: scope.assigneeId,
    assignmentRevision: 3,
    status: "active",
  };
  const order = {
    taskId: task.id,
    kind: "individual-service",
    paymentMode: "fixed",
  };
  const event = {
    id: scope.eventId,
    pending: true,
    taskId: task.id,
    assignmentRevision: 3,
    detail: { replyActionId: "reply-action" },
  };
  const initialStartedAt = "2024-01-01T00:00:00.000Z";
  const payload: IAiExecutionActionPayload = {
    version: AI_EXECUTION_ACTION_VERSION,
    runId: `reply:${event.id}`,
    phase: "reply_generation",
    status: "running",
    replySocialProfileId: scope.assigneeId,
    startedAt: initialStartedAt,
    steps: [],
  };
  const action = {
    id: event.detail.replyActionId,
    variant: AI_EXECUTION_ACTION_VARIANT,
    payload,
  };
  const update = jest.fn(
    async ({ data }: { data: { payload: IAiExecutionActionPayload } }) => {
      action.payload = data.payload;
    },
  );
  const service = new Service({
    modules: {
      crm: {
        task: {
          withTask: async (
            _input: unknown,
            run: (task: unknown) => Promise<unknown>,
          ) => run(task),
          getFunnel: async () => ({
            definition: {
              workFunding: { payer: "store-owner", currencyId: "usd" },
              stages: [
                { id: "file", name: "Подготовка результата", actions: [] },
              ],
            },
          }),
        },
        tasksToStages: {
          findById: async () => event,
        },
      },
      social: {
        action: { findById: async () => action, update },
      },
      ecommerce: {
        order: {
          work: {
            tariff: EcommerceOrderWork.prototype.tariff,
            findByOrder: async () => order,
          },
        },
      },
    },
  } as never);
  const notice = jest
    .spyOn(service, "postOrderNotice")
    .mockResolvedValue("notice");
  for (let i = 0; i < 2; i++) {
    await expect(service.notifyStoreFundingDelay(scope)).resolves.toBe(true);
  }
  expect(update).toHaveBeenCalledTimes(1);
  expect(parseAiExecutionActionPayload(action)).toMatchObject({
    status: "awaiting-funds",
    startedAt: initialStartedAt,
  });
  expect(notice.mock.calls.map(([, message]) => message.key)).toEqual([
    "work-funding-delay:event",
    "work-funding-delay:event",
  ]);
  expect(notice.mock.calls[0][1].text).toContain(
    "магазину нужно пополнить свой счёт в USD",
  );
  order.paymentMode = "metered";
  await expect(service.notifyStoreFundingDelay(scope)).resolves.toBe(true);
  expect(notice.mock.calls[2][1].key).toBe("work-funding-delay:event");
  expect(update).toHaveBeenCalledTimes(1);

  await service.resumeReplyAfterFunding(event as CrmTaskEvent);
  expect(update).toHaveBeenCalledTimes(2);
  expect(update.mock.calls[1][0]).toMatchObject({
    id: action.id,
    data: { payload: { status: "running" } },
  });
  expect(Date.parse(action.payload.startedAt)).toBeGreaterThan(
    Date.parse(initialStartedAt),
  );
});
