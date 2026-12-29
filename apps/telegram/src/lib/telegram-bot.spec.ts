/// <reference types="jest" />

/**
 * @jest-environment node
 *
 * BDD Suite: Telegram adapter normalization.
 *
 * Given: Telegram returns transport-specific messages and files.
 * When: the adapter prepares them for RBAC ingestion.
 * Then: transport controls and files are normalized without transport-owned AI routing.
 */

const mockBlobifyFiles = jest.fn();
const mockTelegramCommands = jest.fn();
const mockTelegramMessageCreate = jest.fn();
const mockTelegramThreadCreate = jest.fn();
const mockTelegramBootstrap = jest.fn();
const mockTelegramSyncMembership = jest.fn();
const mockTelegramOrderCheckout = jest.fn();
const mockTelegramSocialAction = jest.fn();
const mockBillingInvoiceFindById = jest.fn();
const mockBillingPaymentIntentFind = jest.fn();
const mockBillingProviderWebhook = jest.fn();
const mockBillingPaymentIntentsToInvoicesFind = jest.fn();
const mockEcommerceOrdersToPaymentIntentsFind = jest.fn();
const mockEcommerceOrderFind = jest.fn();

const TELEGRAM_WEBHOOK_SECRET = "9c4a1f7e2b5d8036a9c4a1f7e2b5d8036";

let mockWebhookSecret: string | undefined = TELEGRAM_WEBHOOK_SECRET;

jest.mock("@sps/shared-third-parties/telegram", () => ({
  TelegramBot: jest.requireActual("grammy").Bot,
}));

jest.mock("@sps/shared-utils", () => {
  return {
    ...jest.requireActual("@sps/shared-utils"),
    API_SERVICE_URL: "http://api.test",
    NEXT_PUBLIC_API_SERVICE_URL: "http://api.test",
    NEXT_PUBLIC_TELEGRAM_SERVICE_URL: "https://telegram.example.com",
    RBAC_JWT_SECRET: "jwt-secret",
    RBAC_JWT_TOKEN_LIFETIME_IN_SECONDS: 3600,
    RBAC_SECRET_KEY: "rbac-secret",
    TELEGRAM_SERVICE_BOT_TOKEN: "telegram-token",
    TELEGRAM_SERVICE_BOT_USERNAME: "singlepagestartup_bot",
    // A getter so a scenario can withdraw the configured secret; the transport
    // reads this value when it constructs and when it registers, never at
    // module scope.
    get TELEGRAM_SERVICE_WEBHOOK_SECRET() {
      return mockWebhookSecret;
    },
  };
});

jest.mock("@sps/agent/models/agent/sdk/server", () => {
  return {
    api: {
      telegramCommands: (...args: unknown[]) => mockTelegramCommands(...args),
    },
  };
});

jest.mock("@sps/rbac/models/subject/sdk/server", () => {
  return {
    api: {
      authenticationIsAuthorized: jest.requireActual(
        "@sps/rbac/models/subject/sdk/server/src/lib/singlepage/authentication/is-authorized",
      ).action,
      socialModuleChatFindByIdThreadCreate: (...args: unknown[]) =>
        mockTelegramThreadCreate(...args),
      socialModuleProfileFindByIdChatFindByIdThreadFindByIdMessageCreate: (
        ...args: unknown[]
      ) => mockTelegramMessageCreate(...args),
      ecommerceModuleOrderPaymentWebhook: (...args: unknown[]) =>
        mockBillingProviderWebhook(...args),
      telegramBootstrap: (...args: unknown[]) => mockTelegramBootstrap(...args),
      telegramSyncMembership: (...args: unknown[]) =>
        mockTelegramSyncMembership(...args),
      customerWorkTelegramCheckout: (...args: unknown[]) =>
        mockTelegramOrderCheckout(...args),
      socialModuleProfileFindByIdChatFindByIdActionCreate: (
        ...args: unknown[]
      ) => mockTelegramSocialAction(...args),
    },
  };
});

jest.mock("@sps/backend-utils", () => {
  return {
    ...jest.requireActual("@sps/backend-utils"),
    blobifyFiles: (...args: unknown[]) => mockBlobifyFiles(...args),
  };
});

jest.mock("@sps/providers-kv", () => ({ Provider: jest.fn() }));

jest.mock("@sps/billing/models/invoice/sdk/server", () => ({
  api: {
    findById: (...args: unknown[]) => mockBillingInvoiceFindById(...args),
  },
}));

jest.mock("@sps/billing/models/payment-intent/sdk/server", () => ({
  api: {
    find: (...args: unknown[]) => mockBillingPaymentIntentFind(...args),
  },
}));

jest.mock(
  "@sps/billing/relations/payment-intents-to-invoices/sdk/server",
  () => ({
    api: {
      find: (...args: unknown[]) =>
        mockBillingPaymentIntentsToInvoicesFind(...args),
    },
  }),
);

jest.mock(
  "@sps/ecommerce/relations/orders-to-billing-module-payment-intents/sdk/server",
  () => ({
    api: {
      find: (...args: unknown[]) =>
        mockEcommerceOrdersToPaymentIntentsFind(...args),
    },
  }),
);

jest.mock("@sps/ecommerce/models/order/sdk/server", () => ({
  api: {
    find: (...args: unknown[]) => mockEcommerceOrderFind(...args),
  },
}));

import { Hono } from "hono";
import { telegramStorefrontCommands } from "./telegram-storefront";
import { AsyncLocalStorage } from "node:async_hooks";
import { Middleware as IsAuthorizedMiddleware } from "../../../../libs/middlewares/src/lib/is-authorized";
import {
  customerWorkRateCallback,
  route as subjectRoute,
} from "@sps/rbac/models/subject/sdk/model";
import { customerWorkTelegramCheckout } from "@sps/rbac/models/subject/sdk/server/src/lib/singlepage/ecommerce-module/customer-work";
import { Controller as SubjectController } from "@sps/rbac/models/subject/backend/app/api/src/lib/controller";
import { Service as CustomerWork } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/startup/ecommerce/customer-work";
import { ChatInput } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/startup/social-module/chat/input";
import { OrderChatCheckout } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/startup/ecommerce/customer-work/checkout";
import { orderCheckoutTelegramInteraction } from "@sps/rbac/models/subject/sdk/model/src/lib/order-work";
import type { IOrderPaymentConversation } from "@sps/ecommerce/models/order/sdk/model";
import {
  isTelegramBotAuthoredMessage,
  isDuplicateTelegramStarPaymentError,
  isTelegramMessageAddressedToBot,
  isTransientTelegramApiError,
  normalizeTelegramTransportControls,
  TelegarmBot,
} from "./telegram-bot";

function mockPayableTelegramStarCheckout() {
  mockBillingInvoiceFindById.mockResolvedValue({
    id: "invoice-1",
    amount: 1,
    status: "open",
    provider: "telegram-star",
    providerId: null,
  });
  mockBillingPaymentIntentsToInvoicesFind.mockResolvedValue([
    {
      invoiceId: "invoice-1",
      paymentIntentId: "payment-intent-1",
    },
  ]);
  mockBillingPaymentIntentFind.mockResolvedValue([
    {
      id: "payment-intent-1",
      status: "requires_payment_method",
    },
  ]);
  mockEcommerceOrdersToPaymentIntentsFind.mockResolvedValue([
    {
      orderId: "order-1",
      billingModulePaymentIntentId: "payment-intent-1",
    },
  ]);
  mockEcommerceOrderFind.mockResolvedValue([
    {
      id: "order-1",
      status: "paying",
    },
  ]);
}

function createBootstrapResult() {
  return {
    rbacModuleSubject: { id: "subject-1" },
    personalAiRbacModuleSubject: { id: "personal-ai-subject-1" },
    socialModuleProfile: { id: "profile-1" },
    personalAiSocialModuleProfile: { id: "personal-ai-profile-1" },
    socialModuleChat: { id: "chat-1" },
    socialModuleThread: { id: "thread-1" },
  };
}

describe("Given: Telegram Stars checkout and payment updates", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  /**
   * BDD Scenario
   * Given: an open Telegram Star invoice belongs to a payable order.
   * When: Telegram asks whether checkout may proceed.
   * Then: the adapter accepts the pre-checkout query.
   */
  it("When: invoice and order are payable Then: accepts pre-checkout", async () => {
    mockPayableTelegramStarCheckout();
    const answerPreCheckoutQuery = jest.fn().mockResolvedValue(true);
    const bot = Object.create(TelegarmBot.prototype) as any;
    const ctx = {
      from: { id: 101, language_code: "ru" },
      preCheckoutQuery: {
        currency: "XTR",
        total_amount: 1,
        invoice_payload: "invoice-1",
      },
      answerPreCheckoutQuery,
    } as any;

    await bot.handleTelegramStarPreCheckout(ctx);

    expect(answerPreCheckoutQuery).toHaveBeenCalledWith(true);
  });

  /**
   * BDD Scenario
   * Given: a legacy open Telegram Star invoice belongs to a canceled order.
   * When: Telegram asks whether checkout may proceed.
   * Then: the adapter rejects the stale invoice before Telegram charges the user.
   */
  it("When: linked order is canceled Then: rejects pre-checkout", async () => {
    mockPayableTelegramStarCheckout();
    mockEcommerceOrderFind.mockResolvedValue([
      {
        id: "order-1",
        status: "canceled",
      },
    ]);
    const answerPreCheckoutQuery = jest.fn().mockResolvedValue(true);
    const bot = Object.create(TelegarmBot.prototype) as any;
    const ctx = {
      from: { id: 101, language_code: "ru" },
      preCheckoutQuery: {
        currency: "XTR",
        total_amount: 1,
        invoice_payload: "invoice-1",
      },
      answerPreCheckoutQuery,
    } as any;

    await bot.handleTelegramStarPreCheckout(ctx);

    expect(answerPreCheckoutQuery).toHaveBeenCalledWith(false, {
      error_message:
        "Счёт больше недействителен. Вернитесь к заказу и запросите новый счёт.",
    });
  });

  /**
   * BDD Scenario
   * Given: Telegram reports the first valid payment for a payable invoice.
   * When: the adapter commits the provider webhook.
   * Then: it confirms the payment to the user without issuing a refund.
   */
  it("When: first payment succeeds Then: confirms it to the user", async () => {
    mockPayableTelegramStarCheckout();
    mockBillingProviderWebhook.mockResolvedValue({ code: 0 });
    const refundStarPayment = jest.fn();
    const reply = jest.fn().mockResolvedValue(undefined);
    const bot = Object.create(TelegarmBot.prototype) as any;
    const ctx = {
      from: { id: 101, language_code: "ru" },
      message: {
        successful_payment: {
          currency: "XTR",
          total_amount: 1,
          invoice_payload: "invoice-1",
          telegram_payment_charge_id: "telegram-charge-1",
          provider_payment_charge_id: "provider-charge-1",
        },
      },
      api: { refundStarPayment },
      reply,
    } as any;

    await bot.handleTelegramStarSuccessfulPayment(ctx);

    expect(mockBillingProviderWebhook).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          invoice_payload: "invoice-1",
          telegram_payment_charge_id: "telegram-charge-1",
        }),
      }),
    );
    expect(refundStarPayment).not.toHaveBeenCalled();
    expect(reply).toHaveBeenCalledWith(
      "✅ Оплата успешно получена. Подписка будет активирована в ближайшее время.",
    );
  });

  /**
   * BDD Scenario
   * Given: a paid invoice receives another successful_payment with a different charge id.
   * When: the adapter validates the already charged update.
   * Then: it refunds the duplicate charge and does not process the invoice twice.
   */
  it("When: another charge targets a paid invoice Then: refunds it", async () => {
    mockBillingInvoiceFindById.mockResolvedValue({
      id: "invoice-1",
      amount: 1,
      status: "paid",
      provider: "telegram-star",
      providerId: "telegram-charge-1",
    });
    const refundStarPayment = jest.fn().mockResolvedValue(true);
    const reply = jest.fn().mockResolvedValue(undefined);
    const bot = Object.create(TelegarmBot.prototype) as any;
    const ctx = {
      from: { id: 101, language_code: "ru" },
      message: {
        successful_payment: {
          currency: "XTR",
          total_amount: 1,
          invoice_payload: "invoice-1",
          telegram_payment_charge_id: "telegram-charge-2",
          provider_payment_charge_id: "provider-charge-2",
        },
      },
      api: { refundStarPayment },
      reply,
    } as any;

    await bot.handleTelegramStarSuccessfulPayment(ctx);

    expect(refundStarPayment).toHaveBeenCalledWith(101, "telegram-charge-2");
    expect(mockBillingProviderWebhook).not.toHaveBeenCalled();
    expect(reply).toHaveBeenCalledWith(
      "↩️ Этот счёт уже недействителен или был оплачен ранее. Списанные Telegram Stars возвращены. Вернитесь к заказу и запросите новый счёт.",
    );
  });

  /**
   * BDD Scenario
   * Given: Telegram redelivers the same successful charge for its already-paid invoice.
   * When: the adapter validates the original charge id.
   * Then: it treats the update idempotently and does not refund the valid payment.
   */
  it("When: the original charge is redelivered Then: keeps it idempotent", async () => {
    mockBillingInvoiceFindById.mockResolvedValue({
      id: "invoice-1",
      amount: 1,
      status: "paid",
      provider: "telegram-star",
      providerId: "telegram-charge-1",
    });
    const refundStarPayment = jest.fn();
    const reply = jest.fn().mockResolvedValue(undefined);
    const bot = Object.create(TelegarmBot.prototype) as any;
    const ctx = {
      from: { id: 101, language_code: "ru" },
      message: {
        successful_payment: {
          currency: "XTR",
          total_amount: 1,
          invoice_payload: "invoice-1",
          telegram_payment_charge_id: "telegram-charge-1",
          provider_payment_charge_id: "provider-charge-1",
        },
      },
      api: { refundStarPayment },
      reply,
    } as any;

    await bot.handleTelegramStarSuccessfulPayment(ctx);

    expect(refundStarPayment).not.toHaveBeenCalled();
    expect(mockBillingProviderWebhook).not.toHaveBeenCalled();
    expect(reply).toHaveBeenCalledWith(
      "✅ Оплата успешно получена. Подписка будет активирована в ближайшее время.",
    );
  });

  /**
   * BDD Scenario
   * Given: a concurrent payment loses the invoice update race.
   * When: Billing reports that another Telegram charge already paid the invoice.
   * Then: duplicate-payment classification enables the adapter refund path.
   */
  it("When: Billing reports another charge Then: classifies the duplicate", () => {
    expect(
      isDuplicateTelegramStarPaymentError(
        new Error(
          '{"message":"Validation error. Invoice is already paid by another Telegram charge"}',
        ),
      ),
    ).toBe(true);
  });
});

describe("Given: Telegram resolves the subject and conversation", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  /**
   * BDD Scenario: ordinary messages resolve the conversation.
   *
   * Given: an existing subject sends a message.
   * When: the transport resolves its subject, profile, chat, and thread.
   * Then: membership is synchronized.
   */
  it("When: an existing subject sends a message Then: resolves the conversation and synchronizes membership", async () => {
    mockTelegramBootstrap.mockResolvedValue(createBootstrapResult());
    const bot = Object.create(TelegarmBot.prototype) as any;
    bot.synchronizeRbacModuleRole = jest.fn().mockResolvedValue(undefined);
    const ctx = {
      from: { id: 101 },
      chat: { id: 202 },
      message: { text: "Обычное сообщение" },
    } as any;

    await expect(
      bot.rbacModuleSubjectWithSocialModuleProfileAndChatFindOrCreate({ ctx }),
    ).resolves.toEqual(
      expect.objectContaining({
        rbacModuleSubject: { id: "subject-1" },
        socialModuleThread: { id: "thread-1" },
      }),
    );

    expect(bot.synchronizeRbacModuleRole).toHaveBeenCalledTimes(1);
  });

  /**
   * BDD Scenario: API replacement task is still migrating.
   *
   * Given: Telegram receives a message while the API connection is temporarily unavailable.
   * When: bootstrap retries after the transient transport failure.
   * Then: the same update continues after API readiness without showing a terminal error.
   */
  it("When: API bootstrap is temporarily unavailable Then: retries the same update", async () => {
    mockTelegramBootstrap
      .mockRejectedValueOnce(
        new Error("Unable to connect. Is the computer able to access the url?"),
      )
      .mockResolvedValueOnce(createBootstrapResult());
    const bot = Object.create(TelegarmBot.prototype) as any;
    bot.getTelegramBootstrapRetryDelays = jest.fn(() => [0]);
    bot.synchronizeRbacModuleRole = jest.fn().mockResolvedValue(undefined);
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    const ctx = {
      from: { id: 101 },
      chat: { id: 202 },
      message: { text: "/knowledge вопрос" },
    } as any;

    try {
      await expect(
        bot.rbacModuleSubjectWithSocialModuleProfileAndChatFindOrCreate({
          ctx,
        }),
      ).resolves.toEqual(
        expect.objectContaining({
          rbacModuleSubject: { id: "subject-1" },
          socialModuleThread: { id: "thread-1" },
        }),
      );
    } finally {
      warn.mockRestore();
    }

    expect(mockTelegramBootstrap).toHaveBeenCalledTimes(2);
    expect(bot.synchronizeRbacModuleRole).toHaveBeenCalledTimes(1);
  });

  /**
   * BDD Scenario: validation failure is permanent.
   *
   * Given: Telegram bootstrap rejects an invalid request.
   * When: transient-error classification inspects the failure.
   * Then: the adapter does not retry a permanent application error.
   */
  it("When: API bootstrap fails validation Then: does not classify it as transient", () => {
    expect(
      isTransientTelegramApiError(
        new Error("Validation error. Telegram user id is required"),
      ),
    ).toBe(false);
    expect(
      isTransientTelegramApiError(
        new Error("Unable to connect. Is the computer able to access the url?"),
      ),
    ).toBe(true);
  });

  /**
   * BDD Scenario: adjacent topic and start updates settle independently.
   *
   * Given: a topic-service update arrives alongside a /start message.
   * When: both background tasks run concurrently.
   * Then: both updates synchronize membership without emitting a fallback.
   */
  it("When: topic creation and start overlap Then: both settle without fallback", async () => {
    mockTelegramBootstrap
      .mockResolvedValueOnce(createBootstrapResult())
      .mockResolvedValueOnce(createBootstrapResult());
    const bot = Object.create(TelegarmBot.prototype) as any;
    bot.synchronizeRbacModuleRole = jest.fn().mockResolvedValue(undefined);
    const reply = jest.fn().mockResolvedValue(undefined);
    const topicCtx = {
      from: { id: 101, language_code: "ru" },
      chat: { id: 202 },
      message: {
        message_thread_id: 303,
        forum_topic_created: { name: "Новый тред" },
      },
      reply,
    } as any;
    const startCtx = {
      from: { id: 101, language_code: "ru" },
      chat: { id: 202 },
      message: { text: "/start", message_thread_id: 303 },
      reply,
    } as any;

    await Promise.all([
      bot.runIncomingMessageInBackground({
        ctx: topicCtx,
        label: "message:forum_topic_created",
        task: async () => {
          await bot.rbacModuleSubjectWithSocialModuleProfileAndChatFindOrCreate(
            {
              ctx: topicCtx,
              telegram: { messageThreadId: "303", isTopicMessage: true },
            },
          );
        },
      }),
      bot.runIncomingMessageInBackground({
        ctx: startCtx,
        label: "message",
        task: async () => {
          await bot.rbacModuleSubjectWithSocialModuleProfileAndChatFindOrCreate(
            {
              ctx: startCtx,
            },
          );
        },
      }),
    ]);

    expect(reply).not.toHaveBeenCalled();
    expect(bot.synchronizeRbacModuleRole).toHaveBeenCalledTimes(2);
  });
});

describe("Given: Telegram bot-authored service messages", () => {
  /**
   * BDD Scenario
   * Given: Telegram emits forum_topic_created after the bot creates a command topic.
   * When: the adapter decides whether the service message belongs to a human sender.
   * Then: it rejects the bot-authored message before RBAC bootstrap can provision a personal AI agent for the bot.
   */
  it("When: the sender is a bot Then: the message is ignored", () => {
    expect(
      isTelegramBotAuthoredMessage({
        from: {
          is_bot: true,
        },
      }),
    ).toBe(true);
    expect(
      isTelegramBotAuthoredMessage({
        from: {
          is_bot: false,
        },
      }),
    ).toBe(false);
  });
});

describe("Given: the Agent Telegram command catalog", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  /**
   * BDD Scenario
   * Given: startup overrides are resolved by the Agent service in apps/api.
   * When: the Telegram transport starts.
   * Then: private chats get storefront commands and group chats get the Agent catalog.
   */
  it("When: the bot starts Then: it synchronizes Agent commands with Telegram", async () => {
    const commands = [
      {
        command: "learn",
        description: "Запомнить материал",
      },
    ];
    const setMyCommands = jest.fn().mockResolvedValue(true);
    const setWebhook = jest.fn().mockResolvedValue(true);
    mockTelegramCommands.mockResolvedValue(commands);
    const bot = Object.create(TelegarmBot.prototype) as any;
    bot.instance = {
      api: {
        setMyCommands,
        setWebhook,
      },
    };

    await expect(bot.run()).resolves.toBe(true);

    expect(mockTelegramCommands).toHaveBeenCalledWith({
      options: {
        headers: {
          "X-RBAC-SECRET-KEY": "rbac-secret",
          "Cache-Control": "no-store",
        },
      },
    });
    expect(setMyCommands).toHaveBeenNthCalledWith(
      1,
      telegramStorefrontCommands,
      {
        scope: { type: "all_private_chats" },
      },
    );
    expect(setMyCommands).toHaveBeenNthCalledWith(2, commands);
    expect(setMyCommands).toHaveBeenNthCalledWith(3, commands, {
      scope: {
        type: "all_group_chats",
      },
    });
    expect(setMyCommands).toHaveBeenNthCalledWith(4, commands, {
      scope: {
        type: "all_chat_administrators",
      },
    });
    // Inverted from the original ordering, which required the catalog to be
    // published first. Registration now leads, because the handler rejects
    // every delivery that is not signed with the secret this call installs.
    expect(setWebhook.mock.invocationCallOrder[0]).toBeLessThan(
      setMyCommands.mock.invocationCallOrder[0],
    );
    expect(bot.telegramPublishedCommands).toEqual(commands);
  });

  /**
   * BDD Scenario
   * Given: a webhook secret is configured for the Telegram transport.
   * When: the transport registers its webhook with Telegram.
   * Then: the registration carries the secret so Telegram signs every delivery.
   */
  it("When: the bot registers its webhook Then: the registration carries the secret", async () => {
    const setMyCommands = jest.fn().mockResolvedValue(true);
    const setWebhook = jest.fn().mockResolvedValue(true);
    mockTelegramCommands.mockResolvedValue([]);
    const bot = Object.create(TelegarmBot.prototype) as any;
    bot.instance = {
      api: {
        setMyCommands,
        setWebhook,
      },
    };

    await expect(bot.run()).resolves.toBe(true);

    expect(setWebhook).toHaveBeenCalledWith(
      "https://telegram.example.com/api/telegram",
      {
        allowed_updates: [],
        secret_token: TELEGRAM_WEBHOOK_SECRET,
      },
    );
  });

  /**
   * BDD Scenario
   * Given: the API command catalog is unavailable at startup.
   * When: the transport runs its startup synchronization.
   * Then: the webhook registration has already been attempted before the catalog fetch.
   */
  it("When: the catalog is unavailable Then: webhook registration is not blocked behind it", async () => {
    const setMyCommands = jest.fn().mockResolvedValue(true);
    const setWebhook = jest.fn().mockResolvedValue(true);
    mockTelegramCommands.mockRejectedValue(new Error("fetch failed"));
    const bot = Object.create(TelegarmBot.prototype) as any;
    bot.instance = {
      api: {
        setMyCommands,
        setWebhook,
      },
    };

    await expect(bot.run()).rejects.toThrow("fetch failed");

    // Ordering inverted deliberately: the handler now rejects any delivery
    // that is not signed, so an unreachable API must not stretch the rejection
    // window from process start out to API availability.
    expect(setWebhook).toHaveBeenCalledTimes(1);
    expect(setMyCommands).toHaveBeenCalledTimes(1);
    expect(setMyCommands).toHaveBeenCalledWith(telegramStorefrontCommands, {
      scope: { type: "all_private_chats" },
    });
  });
});

describe("Given: the Telegram webhook secret", () => {
  afterEach(() => {
    mockWebhookSecret = TELEGRAM_WEBHOOK_SECRET;
  });

  function createWebhookRoute(telegramBot = new TelegarmBot()) {
    // Bot information is pre-set so grammY's lazy initialization does not call
    // the Telegram API; the secret comparison runs immediately after it.
    (telegramBot.instance as any).botInfo = {
      id: 1,
      is_bot: true,
      first_name: "SinglePageStartup",
      username: "singlepagestartup_bot",
      can_join_groups: true,
      can_read_all_group_messages: false,
      supports_inline_queries: false,
    };

    const hono = new Hono();
    hono.post("/", (c) => telegramBot.webhookHandler(c) as any);

    return hono;
  }

  function deliverUpdate(hono: Hono, secretToken?: string) {
    return hono.request("/", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(secretToken === undefined
          ? {}
          : { "X-Telegram-Bot-Api-Secret-Token": secretToken }),
      },
      body: JSON.stringify({ update_id: 1 }),
    });
  }

  /**
   * BDD Scenario
   * Given: a bot token is configured but no webhook secret is.
   * When: the Telegram transport is constructed.
   * Then: construction fails with a configuration error naming the missing variable.
   */
  it("When: the webhook secret is missing Then: the transport refuses to start", () => {
    mockWebhookSecret = undefined;

    expect(() => new TelegarmBot()).toThrow(/TELEGRAM_SERVICE_WEBHOOK_SECRET/);

    mockWebhookSecret = "too-short-to-be-a-secret";

    expect(() => new TelegarmBot()).toThrow(/TELEGRAM_SERVICE_WEBHOOK_SECRET/);
  });

  /**
   * BDD Scenario
   * Given: a webhook secret is configured for the Telegram transport.
   * When: a delivery arrives without the secret header Telegram attaches.
   * Then: the delivery is refused instead of being treated as a real update.
   */
  it("When: a delivery carries no secret header Then: it is refused", async () => {
    const response = await deliverUpdate(createWebhookRoute());

    expect(response.status).toBe(401);
  });

  /**
   * BDD Scenario
   * Given: a webhook secret is configured for the Telegram transport.
   * When: a delivery arrives with a secret header that does not match.
   * Then: the delivery is refused.
   */
  it("When: a delivery carries the wrong secret header Then: it is refused", async () => {
    const response = await deliverUpdate(
      createWebhookRoute(),
      "0000000000000000000000000000000000",
    );

    expect(response.status).toBe(401);
  });

  /**
   * BDD Scenario
   * Given: a webhook secret is configured for the Telegram transport.
   * When: a delivery arrives with the configured secret header.
   * Then: the delivery is accepted and handled.
   */
  it("When: a delivery carries the configured secret header Then: it is accepted", async () => {
    const response = await deliverUpdate(
      createWebhookRoute(),
      TELEGRAM_WEBHOOK_SECRET,
    );

    expect(response.status).toBe(200);
  });

  it("submits a signed group button as the human who clicked in the bot's topic", async () => {
    const bot = new TelegarmBot();
    const route = createWebhookRoute(bot);
    mockTelegramSocialAction.mockReset();
    mockTelegramBootstrap.mockResolvedValue(createBootstrapResult());
    const sent = jest.fn();
    bot.instance.api.config.use(async (_next, method, payload) => {
      sent(method, payload);
      return { ok: true, result: true } as never;
    });
    bot.init();
    const deliver = (
      data: string,
      button: string,
      authorId = 1,
      botClick = false,
    ) =>
      route.request("/", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Telegram-Bot-Api-Secret-Token": TELEGRAM_WEBHOOK_SECRET,
        },
        body: JSON.stringify({
          update_id: 17,
          callback_query: {
            id: "cb-1",
            from: { id: 101, is_bot: botClick, first_name: "Viewer" },
            chat_instance: "fixture",
            data,
            message: {
              date: 1,
              from: { id: authorId, is_bot: true, first_name: "Bot" },
              message_id: 31,
              message_thread_id: 71,
              is_topic_message: true,
              chat: { id: -200, type: "supergroup", title: "Test group" },
              reply_markup: {
                inline_keyboard: [[{ text: "Help", callback_data: button }]],
              },
            },
          },
        }),
      });
    for (const response of [
      await deliver("command_help", "command_help", 10),
      await deliver("command_help", "command_referral"),
      await deliver("command_help", "command_help", 1, true),
      await deliver("checkout_ec_me_pt_old", "checkout_ec_me_pt_old"),
    ])
      expect(response.status).toBe(200);
    expect(mockTelegramSocialAction).not.toHaveBeenCalled();
    expect((await deliver("command_help", "command_help")).status).toBe(200);
    expect(mockTelegramSocialAction).toHaveBeenCalledTimes(1);
    expect(mockTelegramSocialAction).toHaveBeenCalledWith({
      id: "subject-1",
      socialModuleChatId: "chat-1",
      socialModuleProfileId: "profile-1",
      data: {
        socialModuleThreadId: "thread-1",
        nativeButton: {
          callbackId: "cb-1",
          fromId: "101",
          chatId: "-200",
          topicId: "71",
          messageId: "31",
          value: "command_help",
        },
      },
      options: {
        headers: {
          Authorization: expect.stringMatching(/^Bearer /),
          "X-RBAC-SECRET-KEY": "rbac-secret",
        },
      },
    });
    expect(sent).toHaveBeenCalledWith("answerCallbackQuery", {
      callback_query_id: "cb-1",
    });
    mockTelegramSocialAction.mockClear();
  });
});

describe("Private Telegram customer work callbacks", () => {
  const rateId = "198eb432-0ab7-4579-a50c-861bdac4e854";
  const taskId = "3deecf14-bfc4-4459-b478-d52cd0a3bac8";
  const buyerId = "6fc1b594-3fd8-4663-93fa-52451da1df43";
  const checkoutId = "92b7dc52-5a29-4dd0-9976-e0d83640e6c1";

  afterEach(() => {
    jest.restoreAllMocks();
    mockTelegramOrderCheckout.mockReset();
  });

  function fixture() {
    const callbackData = customerWorkRateCallback(rateId);
    const task = {
      id: taskId,
      customerId: buyerId,
      storeId: "store",
      orderId: "order",
      status: "active",
      stageId: "payment",
      assigneeKind: "ai",
      assigneeId: "agent",
    };
    const work = {
      orderId: task.orderId,
      taskId,
      customerId: buyerId,
      storeId: "store",
      state: "awaiting-payment",
      kind: "physical-order",
      files: [],
      paymentConversation: {
        promptId: checkoutId,
      } as IOrderPaymentConversation,
    };
    const checkoutMessage = {
      id: checkoutId,
      variant: "customer-work",
      workReplyKey: `order-checkout:${checkoutId}`,
      interaction: {
        inline_keyboard: [
          [{ text: "Pay", callback_data: "pay" }],
          [{ text: "PayKeeper", callback_data: "method:paykeeper" }],
          [{ text: "Back", callback_data: "back" }],
          [{ text: "Skip", callback_data: "skip" }],
        ],
      },
    };
    const delivery = {
      id: checkoutId,
      status: "sent",
      reciever: "1834",
      sourceSystemId: "42",
    };
    const authenticationMe = jest
      .fn()
      .mockResolvedValue({ authenticated: true });
    const providerCheckout = jest.fn().mockResolvedValue({
      billingModule: {
        invoices: [
          { status: "pending", paymentUrl: "https://payments.test/invoice" },
        ],
      },
    });
    const lockOwner = new AsyncLocalStorage<boolean>();
    let tail = Promise.resolve();
    const subject = {
      findById: async () => ({ variant: "default" }),
      authenticationMe,
      protectedContent: {
        hasGrant: async (subjectId: string, route: string, method: string) =>
          subjectId === buyerId &&
          method === "GET" &&
          route ===
            `${subjectRoute}/${buyerId}/social-module/chats/chat/threads`,
      },
      ecommerceModuleOrderAssertAccess: jest.fn(),
      deanonymize: jest.fn(),
      ecommerceOrderCheckout: providerCheckout,
      repository: {
        withSubjectLock: async (
          _scope: unknown,
          run: () => Promise<unknown>,
        ) => {
          if (lockOwner.getStore()) return run();
          const result = tail.then(() => lockOwner.run(true, run));
          tail = result.then(
            () => undefined,
            () => undefined,
          );
          return result;
        },
      },
      module: {
        identity: { find: async () => [{ id: "identity" }] },
        subjectsToIdentities: { find: async () => [{ subjectId: buyerId }] },
        subjectsToSocialModuleProfiles: {
          find: async () => [
            { variant: "default", socialModuleProfileId: "buyer-profile" },
          ],
        },
      },
      modules: {
        crm: {
          task: {
            findById: async () => task,
            get: async () => task,
            getFunnel: async () => ({
              definition: {
                stages: [
                  {
                    id: task.stageId,
                    name: "Pay",
                    behavior: "external-event",
                    actions: [],
                  },
                ],
              },
            }),
            withTask: async (
              _scope: unknown,
              run: (value: typeof task) => Promise<unknown>,
            ) => run(task),
          },
        },
        ecommerce: {
          order: {
            work: { findByOrder: async () => work },
            patchFulfillment: async (
              _id: string,
              patch: Partial<typeof work>,
            ) => Object.assign(work, patch),
          },
        },
        billing: {
          paymentIntent: {
            isProviderAllowed: ({ provider }: { provider: string }) =>
              provider === "paykeeper",
          },
        },
        notification: {
          notification: {
            find: async () => [delivery],
            findById: async () => delivery,
          },
        },
        social: {
          message: {
            findById: async ({ id }: { id: string }) =>
              id === checkoutId
                ? checkoutMessage
                : id === "email"
                  ? { description: "buyer@example.org" }
                  : undefined,
          },
          chat: {
            findById: async () => ({
              id: "chat",
              variant: "telegram",
              sourceSystemId: "1834",
            }),
          },
          threadsToCrmModuleTasks: {
            channels: async () => [{ chatId: "chat", threadId: "thread" }],
            forThread: async () => ({
              crmModuleTaskId: taskId,
              chatId: "chat",
            }),
          },
          chatsToMessages: { find: async () => [{ chatId: "chat" }] },
          threadsToMessages: { find: async () => [{ threadId: "thread" }] },
          profilesToChats: {
            find: async () => [
              { profileId: "buyer-profile", variant: "default" },
            ],
          },
        },
      },
    } as unknown as ConstructorParameters<typeof CustomerWork>[0];
    const actions = new Map<
      string,
      { id: string; variant: string; payload: Record<string, unknown> }
    >();
    const links = () => {
      const rows: Record<string, string>[] = [];
      return {
        create: async ({ data }: { data: Record<string, string> }) => {
          rows.push({ ...data, variant: "default" });
        },
        find: async ({
          params,
        }: {
          params: { filters: { and: { column: string; value: string }[] } };
        }) =>
          rows.filter((row) =>
            params.filters.and.every(
              (filter) => row[filter.column] === filter.value,
            ),
          ),
      };
    };
    Object.assign(subject.modules.social, {
      action: {
        recordChatButton: async (
          id: string,
          payload: Record<string, unknown>,
        ) => {
          const action = { id, variant: "chat-button", payload };
          actions.set(id, action);
          return action;
        },
        findById: async ({ id }: { id: string }) => actions.get(id),
        acknowledgeChatButton: async (id: string) => {
          const action = actions.get(id);
          if (!action) throw new Error("Missing action");
          action.payload.acknowledged = true;
        },
      },
      profilesToActions: links(),
      threadsToActions: links(),
      chatsToActions: links(),
      thread: { findById: async () => ({ variant: "default" }) },
      chatsToThreads: {
        find: async () => [
          { chatId: "chat", threadId: "thread", variant: "default" },
        ],
      },
      profile: {
        find: async () => [{ id: "buyer-profile", variant: "telegram" }],
      },
    });
    const service = new CustomerWork(subject);
    jest.spyOn(service, "assertChatAccess").mockResolvedValue(undefined);
    const chatInput = new ChatInput(subject);
    const handleChatInput = jest.fn(
      (id: string, input: { kind: string; id: string }) =>
        chatInput.handleAction(id, input.id),
    );
    Object.assign(subject, {
      customerWork: service,
      chatInput,
      handleChatInput,
    });
    const post = jest.fn().mockResolvedValue({ id: "next-prompt" });
    jest
      .spyOn(
        service as unknown as { checkout: OrderChatCheckout },
        "checkout",
        "get",
      )
      .mockReturnValue(new OrderChatCheckout(subject, post));
    const subjectController = new SubjectController({
      customerWork: service,
    } as never);
    const subjects = new Hono();
    for (const entry of subjectController.httpRoutes) {
      subjects.on(
        entry.method,
        [entry.path],
        ...(entry.middlewares ?? []),
        entry.handler,
      );
    }
    const api = new Hono();
    api.use(
      new IsAuthorizedMiddleware({
        dispatchAuthorizationRequest: async (url, init) => {
          const response = await subjects.request(
            url.pathname.slice(subjectRoute.length) + url.search,
            init,
          );
          return response;
        },
      }).init(),
    );
    api.route(subjectRoute, subjects);
    const statuses: number[] = [];
    jest.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const request =
        input instanceof Request
          ? new Request(input, init)
          : new Request(String(input), init);
      const response = await api.fetch(request);
      statuses.push(response.status);
      return response;
    });
    mockTelegramOrderCheckout.mockImplementation((props) =>
      customerWorkTelegramCheckout({ ...props, host: "http://api.test" }),
    );

    const bot = new TelegarmBot();
    (bot.instance as any).botInfo = {
      id: 11,
      is_bot: true,
      first_name: "Test",
      username: "singlepagestartup_bot",
    };
    const acknowledge = jest.fn();
    bot.instance.api.config.use(async (_next, method, payload) => {
      acknowledge(method, payload);
      return { ok: true, result: true } as never;
    });
    bot.init();
    const webhook = new Hono();
    webhook.post("/", (c) => bot.webhookHandler(c) as any);
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    function update(
      options: {
        callbackId?: string;
        chatType?: string;
        fromId?: number;
        messageId?: number;
        data?: string;
        webhookSecret?: string;
      } = {},
    ) {
      return webhook.request("/", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "X-Telegram-Bot-Api-Secret-Token":
            options.webhookSecret ?? TELEGRAM_WEBHOOK_SECRET,
        },
        body: JSON.stringify({
          update_id: 10,
          callback_query: {
            id: options.callbackId ?? "work-rate-callback",
            from: {
              id: options.fromId ?? 1834,
              is_bot: false,
              first_name: "Buyer",
            },
            chat_instance: "telegram-chat-instance",
            data: options.data ?? callbackData,
            message: {
              message_id: options.messageId ?? 23,
              date: 1,
              chat: { id: 1834, type: options.chatType ?? "private" },
              reply_markup: {
                inline_keyboard: [
                  [{ text: "Approve rate", callback_data: callbackData }],
                ],
              },
            },
          },
        }),
      });
    }
    return {
      work,
      checkoutMessage,
      delivery,
      actions,
      handleChatInput,
      authenticationMe,
      providerCheckout,
      post,
      statuses,
      acknowledge,
      update,
    };
  }

  it("retires delivered rate buttons without contacting the API", async () => {
    const f = fixture();
    expect((await f.update()).status).toBe(200);
    expect(f.statuses).toEqual([]);
    expect(f.acknowledge).toHaveBeenCalledWith(
      "answerCallbackQuery",
      expect.objectContaining({
        text: "This button is no longer available. Continue in chat.",
        show_alert: true,
      }),
    );
    expect(f.acknowledge).toHaveBeenCalledWith("editMessageReplyMarkup", {
      chat_id: 1834,
      message_id: 23,
      reply_markup: { inline_keyboard: [] },
    });
    expect(mockTelegramSocialAction).not.toHaveBeenCalled();
  });

  it.each([
    [
      "method",
      "method:paykeeper",
      "email",
      "Send your receipt email.",
      { callback_data: "back" },
    ],
    [
      "email",
      "back",
      "method",
      "Choose a payment method.",
      { callback_data: "method:paykeeper" },
    ],
    [
      "comment",
      "skip",
      "ready",
      "Your order is ready for payment.",
      { callback_data: "pay" },
    ],
    [
      "ready",
      "pay",
      "link",
      "Your payment link is ready.",
      { url: "https://payments.test/invoice" },
    ],
  ] as const)(
    "runs the delivered %s checkout button %s",
    async (step, button, next, prompt, nextButton) => {
      const f = fixture();
      f.work.paymentConversation = {
        step,
        promptId: checkoutId,
        fileId: null,
        provider: "paykeeper",
        emailMessageId: "email",
      };
      const keyboard = orderCheckoutTelegramInteraction(
        f.checkoutMessage,
      )?.inline_keyboard.flat();
      const data = `order-checkout:${button}`;
      expect(
        keyboard?.some(
          (row) => "callback_data" in row && row.callback_data === data,
        ),
      ).toBe(true);
      expect((await f.update({ data, messageId: 42 })).status).toBe(200);
      expect(f.statuses).toEqual([204]);
      expect(f.work.paymentConversation.step).toBe(next);
      await f.update({ data, messageId: 42 });
      await f.update({
        data,
        messageId: 42,
        callbackId: "new-click-on-old-keyboard",
      });
      expect(f.statuses).toEqual([204, 204, 404]);
      expect(f.work.paymentConversation).toMatchObject({
        step: next,
        promptId: "next-prompt",
      });
      expect(f.acknowledge).toHaveBeenCalledWith(
        "answerCallbackQuery",
        expect.objectContaining({
          callback_query_id: "new-click-on-old-keyboard",
          show_alert: true,
        }),
      );
      if (button === "pay") {
        expect(f.providerCheckout).toHaveBeenCalledWith({
          id: buyerId,
          provider: "paykeeper",
          email: "buyer@example.org",
          ecommerceModule: { orders: [{ id: "order" }] },
        });
        expect(f.providerCheckout).toHaveBeenCalledTimes(1);
      } else {
        expect(f.providerCheckout).not.toHaveBeenCalled();
      }
      expect([...f.actions.values()]).toEqual([
        expect.objectContaining({
          payload: expect.objectContaining({ acknowledged: true }),
        }),
      ]);
      expect(f.post).toHaveBeenCalledTimes(1);
      expect(f.post).toHaveBeenCalledWith(
        expect.objectContaining({ id: taskId, customerId: buyerId }),
        expect.stringContaining(prompt),
        [[expect.objectContaining(nextButton)]],
      );
    },
  );

  it("rejects a copied checkout button, different recipient, missing buyer authentication or replaced prompt", async () => {
    const f = fixture();
    const data = "order-checkout:pay";
    f.work.paymentConversation = {
      step: "ready",
      promptId: checkoutId,
      fileId: null,
      provider: "paykeeper",
      emailMessageId: "email",
    };
    async function expectUnchangedOrder(messageId: number) {
      const before = structuredClone(f.work);
      await f.update({ data, messageId });
      expect(f.work).toEqual(before);
    }

    await expectUnchangedOrder(43);
    f.delivery.reciever = "9999";
    await expectUnchangedOrder(42);
    f.delivery.reciever = "1834";
    f.authenticationMe.mockResolvedValueOnce({ authenticated: false });
    await expectUnchangedOrder(42);
    f.work.paymentConversation.promptId = rateId;
    await expectUnchangedOrder(42);
    expect(f.statuses).toEqual([404, 404, 404, 404]);
    expect(f.providerCheckout).not.toHaveBeenCalled();
    expect(f.post).not.toHaveBeenCalled();
  });

  it("rejects a checkout button after its order has left the payment stage", async () => {
    const f = fixture();
    f.work.state = "delivered";
    const before = structuredClone(f.work);
    await f.update({ data: "order-checkout:pay", messageId: 42 });
    expect(f.statuses).toEqual([409]);
    expect(f.acknowledge).toHaveBeenCalledWith(
      "answerCallbackQuery",
      expect.objectContaining({ show_alert: true }),
    );
    expect(f.work).toEqual(before);
    expect(f.providerCheckout).not.toHaveBeenCalled();
  });

  it("rechecks the original receipt, actor and choice before acknowledging a completed action", async () => {
    const f = fixture();
    f.work.paymentConversation = {
      step: "method",
      promptId: checkoutId,
      fileId: null,
    };
    const input = { data: "order-checkout:method:paykeeper", messageId: 42 };
    await f.update(input);
    expect(f.work.paymentConversation).toMatchObject({
      step: "email",
      promptId: "next-prompt",
      provider: "paykeeper",
    });
    const completedWork = structuredClone(f.work);
    const completedActions = structuredClone(f.actions);
    async function replay(replayInput: typeof input) {
      await f.update(replayInput);
      expect(f.work).toEqual(completedWork);
      expect(f.actions).toEqual(completedActions);
    }

    await replay({ ...input, data: "order-checkout:back" });
    f.delivery.sourceSystemId = "44";
    await replay({ ...input, messageId: 44 });
    f.delivery.sourceSystemId = "42";
    f.authenticationMe.mockResolvedValueOnce({ authenticated: false });
    await replay(input);
    await replay(input);
    expect(f.statuses).toEqual([204, 409, 409, 404, 204]);
    const accepted = [
      "answerCallbackQuery",
      expect.objectContaining({ text: "Done", show_alert: false }),
    ];
    const rejected = [
      "answerCallbackQuery",
      expect.objectContaining({
        text: "Action unavailable. Check the latest payment message.",
        show_alert: true,
      }),
    ];
    expect(f.acknowledge.mock.calls).toEqual([
      accepted,
      rejected,
      rejected,
      rejected,
      accepted,
    ]);
    expect(f.actions.size).toBe(1);
    expect(f.post).toHaveBeenCalledTimes(1);
  });

  it("retries a failed payment only while its original keyboard is current", async () => {
    const f = fixture();
    f.work.paymentConversation = {
      step: "ready",
      promptId: checkoutId,
      fileId: null,
      provider: "paykeeper",
      emailMessageId: "email",
    };
    const input = { data: "order-checkout:pay", messageId: 42 };
    f.providerCheckout.mockRejectedValueOnce(
      new Error("Fixture payment unavailable"),
    );
    await f.update(input);
    expect(f.statuses[0]).toBeGreaterThanOrEqual(400);
    expect(f.providerCheckout).toHaveBeenCalledTimes(1);
    f.work.paymentConversation.promptId = rateId;
    await f.update(input);
    expect(f.statuses[1]).toBe(404);
    expect(f.providerCheckout).toHaveBeenCalledTimes(1);
    expect(f.post).not.toHaveBeenCalled();
    f.work.paymentConversation.promptId = checkoutId;
    await f.update(input);
    await f.update(input);
    expect(f.statuses.slice(2)).toEqual([204, 204]);
    const rejected = [
      "answerCallbackQuery",
      expect.objectContaining({
        text: "Action unavailable. Check the latest payment message.",
        show_alert: true,
      }),
    ];
    const accepted = [
      "answerCallbackQuery",
      expect.objectContaining({ text: "Done", show_alert: false }),
    ];
    expect(f.acknowledge.mock.calls).toEqual([
      rejected,
      rejected,
      accepted,
      accepted,
    ]);
    expect(f.providerCheckout).toHaveBeenCalledTimes(2);
    expect(f.post).toHaveBeenCalledTimes(1);
    expect(f.post).toHaveBeenCalledWith(
      expect.objectContaining({ id: taskId, customerId: buyerId }),
      expect.stringContaining("Your payment link is ready."),
      [[expect.objectContaining({ url: "https://payments.test/invoice" })]],
    );
    expect(f.actions.size).toBe(1);
  });

  it("acknowledges concurrent redeliveries of one callback after a single payment", async () => {
    const f = fixture();
    f.work.paymentConversation = {
      step: "ready",
      promptId: checkoutId,
      fileId: null,
      provider: "paykeeper",
      emailMessageId: "email",
    };
    f.providerCheckout.mockImplementationOnce(async () => {
      await new Promise((resolve) => setTimeout(resolve, 30));
      return {
        billingModule: {
          invoices: [
            { status: "pending", paymentUrl: "https://payments.test/invoice" },
          ],
        },
      };
    });
    const input = {
      callbackId: "payment-callback",
      data: "order-checkout:pay",
      messageId: 42,
    };
    await Promise.all([f.update(input), f.update(input)]);
    expect(f.statuses).toEqual([204, 204]);
    const accepted = [
      "answerCallbackQuery",
      expect.objectContaining({
        callback_query_id: input.callbackId,
        text: "Done",
        show_alert: false,
      }),
    ];
    expect(f.acknowledge.mock.calls).toEqual([accepted, accepted]);
    expect(f.providerCheckout).toHaveBeenCalledTimes(1);
    expect(f.post).toHaveBeenCalledTimes(1);
    expect(f.post).toHaveBeenCalledWith(
      expect.objectContaining({ id: taskId, customerId: buyerId }),
      expect.stringContaining("Your payment link is ready."),
      [[expect.objectContaining({ url: "https://payments.test/invoice" })]],
    );
    expect(f.actions.size).toBe(1);
  });

  it("acknowledges payment that completes before the follow-up check", async () => {
    const f = fixture();
    f.work.paymentConversation = {
      step: "ready",
      promptId: checkoutId,
      fileId: null,
      provider: "paykeeper",
      emailMessageId: "email",
    };
    f.providerCheckout.mockImplementationOnce(async () => {
      f.work.state = "paid";
      return { billingModule: { invoices: [{ status: "paid" }] } };
    });
    const input = {
      callbackId: "payment-callback",
      data: "order-checkout:pay",
      messageId: 42,
    };
    await f.update(input);
    await f.update(input);
    expect(f.statuses).toEqual([204, 204]);
    const accepted = [
      "answerCallbackQuery",
      expect.objectContaining({
        callback_query_id: input.callbackId,
        text: "Done",
        show_alert: false,
      }),
    ];
    expect(f.acknowledge.mock.calls).toEqual([accepted, accepted]);
    expect(f.providerCheckout).toHaveBeenCalledTimes(1);
    expect(f.post).not.toHaveBeenCalled();
  });

  it("leaves other Telegram messages alone when old rate callback data does not match", async () => {
    const f = fixture();
    expect((await f.update({ webhookSecret: "wrong" })).status).toBe(401);
    expect((await f.update({ fromId: 2222 })).status).toBe(200);
    expect((await f.update({ chatType: "group" })).status).toBe(200);
    expect((await f.update({ data: "work-rate:not-a-uuid" })).status).toBe(200);
    expect(f.statuses).toEqual([]);
    expect(f.acknowledge.mock.calls.map(([method]) => method)).toEqual([
      "answerCallbackQuery",
      "answerCallbackQuery",
      "answerCallbackQuery",
    ]);
    expect(mockTelegramSocialAction).not.toHaveBeenCalled();
  });
});

describe("Given: Telegram transport controls", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  /**
   * BDD Scenario
   * Given: a private Telegram message starts with the native learn command.
   * When: the adapter normalizes the message for RBAC ingestion.
   * Then: it preserves the domain command without adding Knowledge semantics.
   */
  it("When: /learn is normalized Then: it stays /learn", () => {
    expect(
      normalizeTelegramTransportControls({
        botUsername: "singlepagestartup_bot",
        description: "/learn Новый факт о проекте",
      }),
    ).toBe("/learn Новый факт о проекте");
  });

  /**
   * BDD Scenario
   * Given: a Telegram message already uses the canonical web-chat controls.
   * When: the adapter normalizes the message for RBAC ingestion.
   * Then: it preserves the controls without adding a duplicate mention.
   */
  it("When: canonical controls are normalized Then: they stay unchanged", () => {
    expect(
      normalizeTelegramTransportControls({
        botUsername: "singlepagestartup_bot",
        description: "@knowledge /learn Новый факт о проекте",
      }),
    ).toBe("@knowledge /learn Новый факт о проекте");
  });

  /**
   * BDD Scenario
   * Given: a group Telegram message addresses the bot before /learn.
   * When: the adapter normalizes the message for RBAC ingestion.
   * Then: it removes the transport mention and preserves the domain command.
   */
  it("When: @bot /learn is normalized Then: it becomes /learn", () => {
    expect(
      normalizeTelegramTransportControls({
        botUsername: "singlepagestartup_bot",
        description: "@singlepagestartup_bot /learn Новый факт",
      }),
    ).toBe("/learn Новый факт");
  });

  /**
   * BDD Scenario
   * Given: Telegram addresses the bot with its standard command suffix.
   * When: the adapter normalizes the message for RBAC ingestion.
   * Then: it strips the bot suffix from any command.
   */
  it("When: /learn@bot is normalized Then: it becomes /learn", () => {
    expect(
      normalizeTelegramTransportControls({
        botUsername: "singlepagestartup_bot",
        description: "/learn@singlepagestartup_bot Новый факт",
      }),
    ).toBe("/learn Новый факт");
  });

  /**
   * BDD Scenario
   * Given: a group Telegram message explicitly requests Knowledge search.
   * When: the adapter removes the bot-addressing mention.
   * Then: it preserves the canonical @knowledge request.
   */
  it("When: @bot @knowledge is normalized Then: it preserves Knowledge search", () => {
    expect(
      normalizeTelegramTransportControls({
        botUsername: "singlepagestartup_bot",
        description: "@singlepagestartup_bot @knowledge Что известно?",
      }),
    ).toBe("@knowledge Что известно?");
  });

  /**
   * BDD Scenario
   * Given: Telegram group messages may use a mention or a command suffix.
   * When: the adapter decides whether the bot is addressed.
   * Then: both supported transport forms are accepted and unrelated text is ignored.
   */
  it("When: group addressing is checked Then: only bot-addressed forms pass", () => {
    expect(
      isTelegramMessageAddressedToBot({
        botUsername: "singlepagestartup_bot",
        description: "@singlepagestartup_bot @knowledge Что известно?",
      }),
    ).toBe(true);
    expect(
      isTelegramMessageAddressedToBot({
        botUsername: "singlepagestartup_bot",
        description: "/thread_new@singlepagestartup_bot Новый тред",
      }),
    ).toBe(true);
    expect(
      isTelegramMessageAddressedToBot({
        botUsername: "singlepagestartup_bot",
        description: "Продолжение сообщения",
        isReplyToBot: true,
      }),
    ).toBe(true);
    expect(
      isTelegramMessageAddressedToBot({
        botUsername: "singlepagestartup_bot",
        description: "@knowledge Что известно?",
      }),
    ).toBe(false);
  });

  /**
   * BDD Scenario
   * Given: a published command is sent from the main flow without a Telegram topic.
   * When: Telegram ingests the command.
   * Then: the adapter creates a topic-backed Social thread and persists the command there.
   */
  it.each(["/start", "/assistant", "/help", "/learn Новый факт"])(
    "When: %s is received in the main flow Then: it starts a topic",
    async (command) => {
      mockTelegramMessageCreate.mockResolvedValue({ id: "message-id" });
      mockTelegramThreadCreate.mockResolvedValue({
        id: "command-thread-id",
        sourceSystemId: "42",
      });
      const bot = Object.create(TelegarmBot.prototype) as any;
      const commandName = command.split(/\s+/)[0].slice(1);
      bot.telegramPublishedCommands = [
        {
          command: commandName,
          description: `Тред команды ${commandName}`,
        },
      ];
      bot.rbacModuleSubjectWithSocialModuleProfileAndChatFindOrCreate = jest
        .fn()
        .mockResolvedValue({
          rbacModuleSubject: { id: "subject-id" },
          socialModuleProfile: { id: "profile-id" },
          socialModuleChat: { id: "chat-id" },
          socialModuleThread: { id: "default-thread-id" },
        });
      bot.signSubjectJwt = jest.fn().mockResolvedValue("jwt-token");
      bot.shouldHandleIncomingMessageInChat = jest.fn().mockReturnValue(true);

      await bot.handleIncomingMessage({
        ctx: {
          chat: { id: 1 },
          from: { id: 2 },
          message: { text: command, date: 1720000000 },
          me: { id: 3 },
          update: { update_id: 17 },
        },
        data: {
          description: command,
          sourceSystemId: "telegram-message-id",
        },
      });

      expect(mockTelegramThreadCreate).toHaveBeenCalledWith({
        id: "subject-id",
        socialModuleChatId: "chat-id",
        data: {
          title: `Тред команды ${commandName}`,
          telegramUpdate: { botId: "3", updateId: 17, messageDate: 1720000000 },
        },
        options: {
          headers: {
            Authorization: "Bearer jwt-token",
            "X-RBAC-SECRET-KEY": "rbac-secret",
          },
        },
      });
      expect(mockTelegramMessageCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            description: command,
          }),
          socialModuleChatId: "chat-id",
          socialModuleProfileId: "profile-id",
          socialModuleThreadId: "command-thread-id",
        }),
      );
    },
  );

  /**
   * BDD Scenario
   * Given: a command is sent inside an existing Telegram topic.
   * When: Telegram ingests the command with message_thread_id.
   * Then: no new topic is created and the command remains in the current Social thread.
   */
  it("When: a command is received in a topic Then: it stays in that topic", async () => {
    mockTelegramMessageCreate.mockResolvedValue({ id: "message-id" });
    const bot = Object.create(TelegarmBot.prototype) as any;
    bot.telegramPublishedCommands = [
      {
        command: "assistant",
        description: "Управлять AI-ассистентом",
      },
    ];
    bot.rbacModuleSubjectWithSocialModuleProfileAndChatFindOrCreate = jest
      .fn()
      .mockResolvedValue({
        rbacModuleSubject: { id: "subject-id" },
        socialModuleProfile: { id: "profile-id" },
        socialModuleChat: { id: "chat-id" },
        socialModuleThread: { id: "existing-topic-thread" },
      });
    bot.signSubjectJwt = jest.fn().mockResolvedValue("jwt-token");
    bot.shouldHandleIncomingMessageInChat = jest.fn().mockReturnValue(true);

    await bot.handleIncomingMessage({
      ctx: {
        chat: { id: 1 },
        from: { id: 2 },
        message: {
          message_thread_id: 42,
          text: "/assistant",
        },
      },
      data: {
        description: "/assistant",
        sourceSystemId: "telegram-message-id",
      },
    });

    expect(mockTelegramThreadCreate).not.toHaveBeenCalled();
    expect(mockTelegramMessageCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        socialModuleThreadId: "existing-topic-thread",
      }),
    );
  });
});

describe("Given: background processing of an incoming Telegram message", () => {
  /**
   * BDD Scenario
   * Given: an incoming message is processed outside the webhook response.
   * When: the background task fails before the message is persisted.
   * Then: the user receives a safe localized error in the original Telegram thread.
   */
  it("When: processing fails Then: the user is notified in the same thread", async () => {
    const reply = jest.fn().mockResolvedValue(null);
    const bot = Object.create(TelegarmBot.prototype) as any;
    const ctx = {
      from: {
        language_code: "ru",
      },
      message: {
        message_thread_id: 42,
      },
      reply,
    } as any;
    const consoleError = jest
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    await expect(
      bot.runIncomingMessageInBackground({
        ctx,
        label: "message",
        task: async () => {
          throw Object.assign(
            new Error(
              JSON.stringify({
                requestId: "request-telegram-123",
                status: 500,
                message: "internal JWT details",
              }),
            ),
            { status: 500 },
          );
        },
      }),
    ).resolves.toBeUndefined();

    expect(reply).toHaveBeenCalledWith(
      "Не удалось обработать сообщение. Попробуйте отправить его ещё раз. Код ошибки: request-telegram-123.",
      {
        message_thread_id: 42,
      },
    );
    expect(reply).not.toHaveBeenCalledWith(
      expect.stringContaining("JWT"),
      expect.anything(),
    );
    expect(consoleError).toHaveBeenCalledWith(
      "Telegram background task failed",
      {
        errorId: "request-telegram-123",
        errorType: "Error",
        label: "message",
        status: 500,
      },
    );
    expect(JSON.stringify(consoleError.mock.calls)).not.toContain(
      "internal JWT details",
    );

    consoleError.mockRestore();
  });

  /**
   * BDD Scenario
   * Given: a local transport failure has no downstream requestId.
   * When: background processing reports the failure.
   * Then: Telegram creates a safe local correlation id and does not log the raw error.
   */
  it("When: requestId is absent Then: creates a safe local reference", async () => {
    const reply = jest.fn().mockResolvedValue(null);
    const bot = Object.create(TelegarmBot.prototype) as any;
    const ctx = {
      from: {
        language_code: "en",
      },
      message: {},
      reply,
    } as any;
    const consoleError = jest
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    await bot.runIncomingMessageInBackground({
      ctx,
      label: "message:local",
      task: async () => {
        throw new Error("secret local payload");
      },
    });

    expect(reply).toHaveBeenCalledWith(
      expect.stringMatching(
        /^We couldn't process your message\. Please try sending it again\. Reference: [0-9a-f-]{36}\.$/,
      ),
    );
    expect(JSON.stringify(consoleError.mock.calls)).not.toContain(
      "secret local payload",
    );

    consoleError.mockRestore();
  });
});

describe("Given: a Telegram /learn message split into transport chunks", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  function createContext(props: {
    messageId: number;
    text: string;
    senderId?: number;
    threadId?: number;
  }) {
    return {
      chat: { id: -100 },
      from: { id: props.senderId || 10 },
      message: {
        message_id: props.messageId,
        message_thread_id: props.threadId || 20,
        text: props.text,
      },
    } as any;
  }

  /**
   * BDD Scenario
   * Given: Telegram splits one long /learn payload into adjacent messages.
   * When: both chunks arrive from the same sender in the same chat thread.
   * Then: the adapter persists one ordered message after the debounce window.
   */
  it("When: continuation chunks arrive Then: they are persisted together", async () => {
    const bot = Object.create(TelegarmBot.prototype) as any;
    const first = createContext({ messageId: 1, text: "/learn Первая часть" });
    const second = createContext({ messageId: 2, text: "Вторая часть" });

    bot.learnCommandBuffer = new Map();
    bot.persistTelegramLearnCommandMessages = jest.fn().mockResolvedValue(null);

    expect(bot.bufferTelegramLearnCommandMessage({ ctx: first })).toBe(true);
    expect(bot.bufferTelegramLearnCommandMessage({ ctx: second })).toBe(true);

    await jest.advanceTimersByTimeAsync(1_500);

    expect(bot.persistTelegramLearnCommandMessages).toHaveBeenCalledTimes(1);
    expect(bot.persistTelegramLearnCommandMessages).toHaveBeenCalledWith({
      messages: [first, second],
    });
  });

  /**
   * BDD Scenario
   * Given: buffered Telegram messages form one /learn request.
   * When: their SPS message payload is built.
   * Then: all text is joined and every Telegram source message id is retained.
   */
  it("When: buffered data is built Then: text and source ids stay ordered", async () => {
    const bot = Object.create(TelegarmBot.prototype) as any;

    const result = await bot.buildTelegramMessageDataFromMessages({
      ctx: createContext({ messageId: 1, text: "/learn Первая часть" }),
      messages: [
        createContext({ messageId: 1, text: "/learn Первая часть" }),
        createContext({ messageId: 2, text: "Вторая часть" }),
      ],
    });

    expect(result).toEqual({
      description: "/learn Первая часть\nВторая часть",
      sourceSystemId: "1",
      metadata: {
        telegram: {
          sourceMessageIds: [1, 2],
        },
      },
    });
  });
});

describe("Given: Telegram file normalization", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  /**
   * BDD Scenario
   * Given: Telegram returns a voice note as Ogg audio.
   * When: the adapter prepares files for RBAC message create.
   * Then: it converts the audio file to MP3 before file-storage receives it.
   */
  it("When: Telegram audio is downloaded Then: it returns an MP3 file", async () => {
    const sourceFile = new File(["ogg"], "voice.oga", {
      type: "audio/ogg",
    });
    const mp3File = new File(["mp3"], "voice.mp3", {
      type: "audio/mpeg",
    });
    mockBlobifyFiles.mockResolvedValue([sourceFile]);
    const bot = Object.create(TelegarmBot.prototype) as any;
    bot.convertTelegramAudioFileToMp3 = jest.fn().mockResolvedValue(mp3File);

    const files = await bot.buildTelegramFiles({
      attachments: [
        {
          fileId: "telegram-file-id",
          mimeType: "audio/ogg",
          title: "telegram-voice-file",
        },
      ],
      ctx: {
        api: {
          getFile: jest.fn().mockResolvedValue({
            file_path: "voice/file.oga",
          }),
        },
      },
    });

    expect(mockBlobifyFiles).toHaveBeenCalledWith({
      files: [
        expect.objectContaining({
          extension: "oga",
          title: "telegram-voice-file",
          type: "audio/ogg",
        }),
      ],
    });
    expect(bot.convertTelegramAudioFileToMp3).toHaveBeenCalledWith({
      file: sourceFile,
      title: "telegram-voice-file",
    });
    expect(files).toEqual([mp3File]);
  });

  /**
   * BDD Scenario
   * Given: Telegram returns a non-audio attachment.
   * When: the adapter prepares files for RBAC message create.
   * Then: it keeps the original file without MP3 conversion.
   */
  it("When: Telegram image is downloaded Then: it keeps the original file", async () => {
    const sourceFile = new File(["image"], "photo.jpg", {
      type: "image/jpeg",
    });
    mockBlobifyFiles.mockResolvedValue([sourceFile]);
    const bot = Object.create(TelegarmBot.prototype) as any;
    bot.convertTelegramAudioFileToMp3 = jest.fn();

    const files = await bot.buildTelegramFiles({
      attachments: [
        {
          fileId: "telegram-file-id",
          mimeType: "image/jpeg",
          title: "telegram-photo",
        },
      ],
      ctx: {
        api: {
          getFile: jest.fn().mockResolvedValue({
            file_path: "photo/file.jpg",
          }),
        },
      },
    });

    expect(bot.convertTelegramAudioFileToMp3).not.toHaveBeenCalled();
    expect(files).toEqual([sourceFile]);
  });
});
