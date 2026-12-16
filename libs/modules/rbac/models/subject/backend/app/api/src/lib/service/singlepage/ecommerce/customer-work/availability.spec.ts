import { catalogFixedPriceLabel, catalogUsagePriceLabel } from "./utils";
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
import type { IModel as CrmTaskEvent } from "@sps/ecommerce/relations/orders-to-crm-module-tasks-to-stages/sdk/model/src/lib/workflow";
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
  const { service, catalogTariff, providerConnections } = fixture(true);
  const first = await service.availability(scope);
  expect(first.workMetered).toBe(true);
  expect(first.workPaymentMode).toBe("metered");
  expect(first.workTariff?.rates[0].input).toBe("0.00002");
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
  await expect(service.availability(scope)).resolves.toMatchObject({
    order: false,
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
  const { service, readTariff, connection, credentialForDispatch } = fixture();
  readTariff.mockResolvedValue({
    mode: "fixed-result",
    currencyId: "rub",
    price: "500",
  });
  await expect(service.availability(scope)).resolves.toMatchObject({
    order: true,
  });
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
    storeId: scope.storeId,
    orderId: "order",
    stageId: "file",
    assigneeKind: "ai",
    assigneeId: scope.assigneeId,
    assignmentRevision: 3,
    status: "active",
  };
  const order = {
    taskId: task.id,
    storeId: task.storeId,
    kind: "individual-service",
    paymentMode: "fixed",
  };
  const event = {
    id: scope.eventId,
    kind: "customer-message",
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
