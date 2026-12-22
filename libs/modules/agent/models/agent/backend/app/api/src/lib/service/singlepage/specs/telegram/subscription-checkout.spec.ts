/**
 * BDD Suite: Telegram subscription checkout callback.
 *
 * Given: the Telegram callback checkout flow calls the RBAC product checkout for the Telegram user who pressed the button.
 * When: the agent service handles a subscription checkout callback, first or repeated.
 * Then: the checkout carries a token of that user's subject, and a repeated checkout produces an existing-subscription message instead of an invoice.
 */

jest.mock("@sps/shared-utils", () => {
  return {
    ...jest.requireActual("@sps/shared-utils"),
    RBAC_SECRET_KEY: "rbac-secret",
    RBAC_JWT_SECRET: "jwt-secret",
    RBAC_JWT_TOKEN_LIFETIME_IN_SECONDS: 3600,
    TELEGRAM_SERVICE_REQUIRED_SUBSCRIPTION_CHANNEL_NAME: "",
    TELEGRAM_SERVICE_REQUIRED_SUBSCRIPTION_CHANNEL_LINK: "",
    TELEGRAM_SERVICE_REQUIRED_SUBSCRIPTION_CHANNEL_ID: "",
    telegramBotServiceMessages: {
      ecommerceModuleOrderAlreadyHaveSubscription: {
        ru: "У вас уже есть активная подписка.",
      },
    },
  };
});

jest.mock("@sps/rbac/models/subject/sdk/server", () => {
  return {
    api: {
      ecommerceModuleProductCheckout: jest.fn(),
      socialModuleProfileFindByIdChatFindByIdThreadFindByIdMessageCreate:
        jest.fn(),
    },
  };
});

import { Service } from "../../index";
import { api as rbacModuleSubjectApi } from "@sps/rbac/models/subject/sdk/server";
import { verifyJwt } from "@sps/backend-utils";

const mockedEcommerceModuleProductCheckout =
  rbacModuleSubjectApi.ecommerceModuleProductCheckout as jest.Mock;

function createService() {
  const service = Object.create(Service.prototype) as Service;
  Object.defineProperty(service, "modules", { value: {} });

  (service as any).extendedEcommerceModuleProduct = jest
    .fn()
    .mockResolvedValue({
      id: "product-subscription",
    });
  (service as any).getMessageFromRbacModuleSubject = jest
    .fn()
    .mockResolvedValue({
      id: "message-subject",
    });
  (service as any).signRbacModuleSubjectJwt = jest
    .fn()
    .mockResolvedValue("message-subject-jwt");
  (service as any).telegramBotReplyMessageCreate = jest
    .fn()
    .mockResolvedValue(undefined);
  (service as any).modules.billing = {
    currency: {
      find: jest.fn().mockResolvedValue([
        {
          id: "currency-telegram-star",
          slug: "telegram-star",
        },
      ]),
    },
  };
  (service as any).statusMessages = {
    ecommerceModuleOrderAlreadyHaveSubscription: {
      ru: "У вас уже есть активная подписка.",
    },
  };

  return service;
}

function createCallbackProps() {
  return {
    jwtToken: "jwt-token",
    rbacModuleSubject: {
      id: "bot-subject",
    },
    shouldReplySocialModuleProfile: {
      id: "telegram-bot-profile",
    },
    socialModuleChat: {
      id: "chat-1",
      sourceSystemId: "telegram-chat-1",
    },
    socialModuleAction: {
      id: "action-1",
    },
    messageFromSocialModuleProfile: {
      id: "sender-profile",
    },
    ecommerceModuleProductId: "product-subscription",
  } as any;
}

describe("Given: a Telegram user presses the checkout button of a product", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  /**
   * BDD Scenario
   *
   * Given: the callback context carries the bot subject's token, while the checkout is for the subject of the Telegram user who pressed the button.
   * When: the Telegram checkout callback handler starts the product checkout.
   * Then: the checkout request carries a token signed for the Telegram user's subject, which the owner-guarded checkout route accepts for that subject.
   */
  it("Then: sends a token of the Telegram user's subject with the checkout", async () => {
    const service = createService();
    delete (service as any).signRbacModuleSubjectJwt;

    mockedEcommerceModuleProductCheckout.mockResolvedValue({
      billingModule: {
        invoices: [],
      },
    });

    await service.telegramBotEcommerceModuleProductFindByIdCheckout(
      createCallbackProps(),
    );

    const [request] = mockedEcommerceModuleProductCheckout.mock.calls[0];
    const authorization = request.options.headers.Authorization;
    expect(request.id).toBe("message-subject");
    expect(authorization).toMatch(/^Bearer /);
    await expect(
      verifyJwt(authorization.slice("Bearer ".length), "jwt-secret", {
        type: "access",
      }),
    ).resolves.toMatchObject({
      subject: { id: "message-subject" },
      typ: "access",
    });
  });

  it("reuses the Social Action's checkout ID after a lost response and gives another click its own ID", async () => {
    const service = createService();
    const result = { billingModule: { invoices: [] } };
    const failure = new TypeError("Failed to fetch");
    mockedEcommerceModuleProductCheckout
      .mockRejectedValueOnce(failure)
      .mockResolvedValue(result);

    await expect(
      service.telegramBotEcommerceModuleProductFindByIdCheckout(
        createCallbackProps(),
      ),
    ).rejects.toBe(failure);
    await service.telegramBotEcommerceModuleProductFindByIdCheckout(
      createCallbackProps(),
    );
    await service.telegramBotEcommerceModuleProductFindByIdCheckout({
      ...createCallbackProps(),
      socialModuleAction: { id: "action-2" },
    });

    const requests = mockedEcommerceModuleProductCheckout.mock.calls.map(
      ([props]) => props.data.requestId,
    );
    expect(requests).toEqual([
      "telegram-checkout:action-1",
      "telegram-checkout:action-1",
      "telegram-checkout:action-2",
    ]);
  });
});

describe("Given: Telegram subscription checkout duplicate handling", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  /**
   * BDD Scenario
   *
   * Given: the RBAC product checkout rejects a Telegram Star checkout because the subject already has the same active subscription.
   * When: the Telegram checkout callback handler catches that validation.
   * Then: it sends the existing-subscription message to the same chat context and does not rethrow.
   */
  it("Then: sends existing-subscription message for duplicate checkout", async () => {
    const service = createService();
    delete (service as any).telegramBotReplyMessageCreate;
    const checkoutMessage =
      "Validation error. Checking out order has active subscription products.";

    mockedEcommerceModuleProductCheckout.mockRejectedValue(
      new Error(
        JSON.stringify({
          message: checkoutMessage,
          status: 400,
          cause: [{ message: checkoutMessage }],
        }),
      ),
    );

    const props = {
      ...createCallbackProps(),
      socialModuleThreadId: "thread-1",
    };

    await expect(
      service.telegramBotEcommerceModuleProductFindByIdCheckout(props),
    ).resolves.toBeUndefined();

    expect(mockedEcommerceModuleProductCheckout).toHaveBeenCalledWith({
      id: "message-subject",
      productId: "product-subscription",
      data: {
        requestId: "telegram-checkout:action-1",
        provider: "telegram-star",
        billingModule: {
          currency: {
            id: "currency-telegram-star",
            slug: "telegram-star",
          },
        },
        account: "telegram-chat-1",
      },
      options: {
        headers: {
          Authorization: "Bearer message-subject-jwt",
        },
      },
    });
    const createMessage =
      rbacModuleSubjectApi.socialModuleProfileFindByIdChatFindByIdThreadFindByIdMessageCreate;
    expect(createMessage).toHaveBeenCalledTimes(1);
    expect(createMessage).toHaveBeenCalledWith({
      id: "bot-subject",
      socialModuleProfileId: "telegram-bot-profile",
      socialModuleChatId: "chat-1",
      socialModuleThreadId: "thread-1",
      data: expect.objectContaining({
        description: "У вас уже есть активная подписка.",
      }),
      options: {
        headers: {
          Authorization: "Bearer jwt-token",
        },
      },
    });
  });
});
