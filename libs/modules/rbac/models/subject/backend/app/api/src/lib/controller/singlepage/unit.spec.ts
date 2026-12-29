/**
 * BDD Suite: subject controller route guards.
 *
 * Given: the subject controller's route table mounted the way the module app mounts it.
 * When: a caller requests a chat model catalog, order lines or an ecommerce checkout, or submits a CRM form.
 * Then: each route checks ownership before invoking the service, and CRM form submission requires an active session.
 */

import { Hono } from "hono";
import {
  RBAC_PUBLIC_CONTEXT_KEY,
  OPEN_ROUTER_ASSISTANT_MODEL,
} from "@sps/shared-utils";
import { HTTPException } from "hono/http-exception";

const mockChatModels = jest.fn();
const mockSubjectsToSocialModuleProfilesFind = jest.fn();
const mockSocialModuleProfileFindById = jest.fn();

jest.mock("@sps/providers-kv", () => ({ Provider: jest.fn() }));

jest.mock("@sps/shared-backend-api", () => ({
  ...jest.requireActual("@sps/shared-backend-api"),
  withConsistencySnapshot: (read: () => Promise<unknown>) => read(),
}));

jest.mock("@sps/shared-utils", () => {
  const actual = jest.requireActual("@sps/shared-utils");

  return {
    ...actual,
    RBAC_JWT_SECRET: "test-jwt-secret",
    RBAC_SECRET_KEY: "test-rbac-secret-key",
    RBAC_RATE_LIMIT_ENABLED: true,
    RBAC_RATE_LIMIT_SESSION_ATTEMPTS_PER_ADDRESS: 2,
    RBAC_RATE_LIMIT_CREDENTIAL_ATTEMPTS_PER_ADDRESS: 2,
    RBAC_RATE_LIMIT_CREDENTIAL_ATTEMPTS_PER_ACCOUNT: 2,
  };
});

jest.mock(
  "@sps/rbac/relations/subjects-to-social-module-profiles/sdk/server",
  () => ({
    api: {
      find: (...args: unknown[]) =>
        mockSubjectsToSocialModuleProfilesFind(...args),
    },
  }),
);

jest.mock("@sps/social/models/profile/sdk/server", () => ({
  api: {
    findById: (...args: unknown[]) => mockSocialModuleProfileFindById(...args),
  },
}));

import { signJwt, verifyJwt } from "@sps/backend-utils";
import { DefaultApp, recipientSockets } from "@sps/shared-backend-api";
import { Controller } from ".";
import { Handler as ModelFavorites } from "./social-module/profile/find-by-id/chat/find-by-id/openrouter/model-favorites";

const catalogPath =
  "/subject-owner/social-module/profiles/profile-owned/chats/chat-1/openrouter/models";

function createApp(service = {}) {
  const app = new DefaultApp(
    {} as any,
    new Controller({
      isAuthorizedService: {
        getSubjectId: async (token: string) =>
          (await verifyJwt(token, "test-jwt-secret", { type: "access" }))
            .subject?.["id"],
      },
      authenticationMe: async () => ({ authenticated: true }),
      socialModuleChatLifecycleAssertSubjectOwnsChat: async () => {},
      socialModuleChatLifecycleAssertThreadBelongsToChat: async () => {},
      ...service,
    } as any) as any,
    {} as any,
  );

  app.useRoutes();

  return app.hono;
}

async function createHeaders(subjectId?: string) {
  const headers: Record<string, string> = {};

  if (subjectId) {
    const token = await signJwt(
      { subjectId, type: "access", lifetimeInSeconds: 60 },
      "test-jwt-secret",
    );

    headers["Authorization"] = `Bearer ${token}`;
  }

  return headers;
}

async function requestCatalog(subjectId?: string) {
  return createApp({
    providerConnections: { chatModels: mockChatModels },
    customerWork: { assertChatAccess: jest.fn().mockResolvedValue(undefined) },
  }).request(catalogPath, {
    headers: await createHeaders(subjectId),
  });
}

it("limits session creation and OAuth callbacks independently while allowing profile and permission reads", async () => {
  const clock = jest.spyOn(Date, "now").mockReturnValue(120_000);
  try {
    const init = jest
      .fn()
      .mockResolvedValue({ jwt: "access", refresh: "refresh" });
    const callback = jest
      .fn()
      .mockResolvedValue({ redirectUrl: "https://host.example/" });
    const app = createApp({
      init,
      authenticationOAuthCallback: callback,
      isAuthorized: jest.fn().mockResolvedValue({ ok: true, public: true }),
    });
    const get = (operation: string) =>
      app.request(
        "/authentication/" + operation,
        {},
        { requestIP: () => ({ address: "203.0.113.47" }) },
      );
    for (let i = 0; i < 2; i++) {
      expect((await get("init")).status).toBe(201);
      expect((await get("oauth/google/callback?code=" + i)).status).toBe(302);
    }
    expect((await get("init")).status).toBe(429);
    expect((await get("oauth/github/callback")).status).toBe(429);
    expect(init).toHaveBeenCalledTimes(2);
    expect(callback).toHaveBeenCalledTimes(2);
    for (let i = 0; i < 3; i++) {
      expect((await get("me")).status).toBe(200);
      expect(
        (
          await get(
            "is-authorized?permission[route]=%2Fapi%2Ftest&permission[method]=GET",
          )
        ).status,
      ).toBe(200);
    }
  } finally {
    clock.mockRestore();
  }
});

/**
 * BDD Scenario: the gateway has already authorized the requested HTTP route.
 * A private role grant permits that operation without another admin lookup.
 * A public grant or an absent authorization decision must not release logs.
 */
describe("diagnostic permissions", () => {
  it.each([
    ["events", "/diagnostics/events"],
    ["summary", "/diagnostics/summary"],
    ["detail", "/diagnostics/events/ca95b5fa-69a5-43af-99d7-d0ad3bb0277f"],
  ])(
    "returns private %s data only after a private grant",
    async (operation, path) => {
      const data = { serverTime: "2026-12-20T01:00:00.000Z" };
      const read = jest.fn().mockResolvedValue(data);
      const app = new Hono<{
        Variables: Record<typeof RBAC_PUBLIC_CONTEXT_KEY, boolean>;
      }>();
      let isPublic: boolean | undefined;
      app.use(async (c, next) => {
        if (isPublic !== undefined) {
          c.set(RBAC_PUBLIC_CONTEXT_KEY, isPublic);
        }
        await next();
      });
      app.route("/", createApp({ diagnostics: { [operation]: read } }));
      const headers = await createHeaders("log-reader");
      const request = () => app.request(path, { headers });
      expect((await request()).status).toBe(403);
      isPublic = true;
      expect((await request()).status).toBe(403);
      expect(read).not.toHaveBeenCalled();

      isPublic = false;
      const response = await request();
      expect(response.status).toBe(200);
      expect(response.headers.get("Cache-Control")).toBe("private, no-store");
      expect(await response.json()).toEqual({ data });
      expect(read).toHaveBeenCalledTimes(1);
    },
  );
});

it("keeps separate registration address and normalized account budgets for requesting and verifying a code", async () => {
  const clock = jest.spyOn(Date, "now").mockReturnValue(120_000);
  try {
    const challengeId = "18fac5b2-a0db-49f7-98db-924d7482ab65";
    const issue = jest.fn().mockResolvedValue({
      challengeId,
      expiresInSeconds: 600,
      retryAfterSeconds: 60,
    });
    const verify = jest
      .fn()
      .mockResolvedValue({ jwt: "access", refresh: "refresh" });
    const app = createApp({
      authenticationEmailAndPasswordRegistrationCode: issue,
      authenticationLoginAndPassowrd: verify,
    });
    app.onError((error, c) => {
      if (error instanceof HTTPException) {
        return c.text(error.message, error.status);
      }
      throw error;
    });

    function register(stage: "" | "/code", address: string, login: string) {
      const body = new FormData();
      body.set(
        "data",
        JSON.stringify({
          login,
          challengeId,
          code: "031502",
          password: "example-password",
        }),
      );
      return app.request(
        `/authentication/email-and-password/registration${stage}`,
        { method: "POST", body },
        { requestIP: () => ({ address }) },
      );
    }

    const email = "owner@example.com";
    expect((await register("/code", "203.0.113.1", email)).status).toBe(202);
    expect(
      (await register("/code", "203.0.113.2", ` ${email.toUpperCase()} `))
        .status,
    ).toBe(202);
    const accountLimited = await register("/code", "203.0.113.3", email);
    expect(accountLimited.status).toBe(429);
    expect(Number(accountLimited.headers.get("retry-after"))).toBeGreaterThan(
      0,
    );
    expect((await register("", "203.0.113.1", email)).status).toBe(201);

    const address = "203.0.113.4";
    expect((await register("", address, "another@example.com")).status).toBe(
      201,
    );
    expect((await register("", address, "third@example.com")).status).toBe(201);
    const addressLimited = await register("", address, "fourth@example.com");
    expect(addressLimited.status).toBe(429);
    expect(addressLimited.headers.get("cache-control")).toBe("no-store");
    expect(
      (await register("/code", address, "fourth@example.com")).status,
    ).toBe(202);
    expect(issue).toHaveBeenCalledTimes(3);
    expect(verify).toHaveBeenCalledTimes(3);
  } finally {
    clock.mockRestore();
  }
});

it("runs publication deletion only for the authenticated Subject in the path", async () => {
  const subjectId = "953d7800-7492-42fa-96b2-0cdf07729bdf";
  const profileId = "522f3c45-1e1e-4d38-acad-872f8abe7c9c";
  const articleId = "aac22def-781e-4162-9aba-39a2323fb6f5";
  const remove = jest.fn().mockResolvedValue({ id: articleId });
  const app = createApp({
    isAuthorizedService: { getSubjectId: async () => subjectId },
    authenticationMe: async () => ({ authenticated: true }),
    authorPublications: {
      assertProfile: jest.fn(),
      managedArticle: async () => ({ id: articleId }),
      delete: remove,
    },
  });
  const path = `/${subjectId}/social-module/profiles/${profileId}/publications/${articleId}`;
  const method = "DELETE";
  const headers = await createHeaders(subjectId);
  expect((await app.request(path, { method })).status).toBe(401);
  const mismatch = await app.request(path.replace(subjectId, profileId), {
    method,
    headers,
  });
  expect(mismatch.status).toBe(401);
  expect(remove).not.toHaveBeenCalled();
  for (const query of [
    "cascade",
    "cascade=1",
    "cascade=True",
    "cascade=true&cascade=false",
    "cascade=true&force=true",
  ]) {
    const invalid = await app.request(path + "?" + query, { method, headers });
    expect({ query, status: invalid.status }).toEqual({ query, status: 422 });
  }
  const unexpectedBody = await app.request(path, {
    method,
    headers,
    body: JSON.stringify({ cascade: true }),
  });
  expect(unexpectedBody.status).toBe(422);
  expect(remove).not.toHaveBeenCalled();
  for (const suffix of ["", "?cascade=false"]) {
    const result = await app.request(path + suffix, { method, headers });
    expect(result.status).toBe(200);
    expect(result.headers.get("cache-control")).toContain("no-store");
    expect(await result.json()).toEqual({ data: { id: articleId } });
    expect(remove).toHaveBeenLastCalledWith({
      subjectId,
      profileId,
      articleId,
    });
  }
});

describe("Given: the OpenRouter model catalog route of a chat", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockChatModels.mockResolvedValue({
      groups: [
        { id: "text", models: [{ id: OPEN_ROUTER_ASSISTANT_MODEL.id }] },
      ],
    });
    mockSubjectsToSocialModuleProfilesFind.mockResolvedValue([
      {
        id: "subject-owner-profile",
        subjectId: "subject-owner",
        variant: "default",
        socialModuleProfileId: "profile-owned",
      },
    ]);
    mockSocialModuleProfileFindById.mockResolvedValue({
      id: "profile-owned",
      variant: "default",
    });
  });

  it("returns thread presence to the signed-in member using only profile identifiers", async () => {
    const threadPresenceMembers = jest
      .fn()
      .mockResolvedValue([
        { subjectId: "member", profileId: "member-profile" },
      ]);
    const assertChatAccess = jest.fn();
    const online = jest
      .spyOn(recipientSockets, "online")
      .mockResolvedValue(new Set(["member"]));
    try {
      const app = createApp({
        chatHistoryRead: { threadPresenceMembers },
        customerWork: { assertChatAccess },
        isAuthorizedService: { getSubjectId: async () => "subject-owner" },
      });
      const path = catalogPath.replace(
        "/openrouter/models",
        "/threads/thread-1/presence",
      );
      expect(
        (
          await app.request(path, {
            headers: await createHeaders("other-subject"),
          })
        ).status,
      ).toBe(401);
      expect(online).not.toHaveBeenCalled();
      const res = await app.request(path, {
        headers: await createHeaders("subject-owner"),
      });
      expect(res.status).toBe(200);
      expect(res.headers.get("cache-control")).toContain("no-store");
      expect(await res.json()).toEqual({ data: { "member-profile": true } });
      expect(assertChatAccess).toHaveBeenCalledWith({
        viewerProfileId: "profile-owned",
        subjectId: "subject-owner",
        chatId: "chat-1",
        threadId: "thread-1",
        edit: false,
      });
      expect(threadPresenceMembers).toHaveBeenCalledWith(
        {
          subjectId: "subject-owner",
          profileId: "profile-owned",
          chatId: "chat-1",
          threadId: "thread-1",
          sharedTaskId: undefined,
        },
        undefined,
      );
    } finally {
      online.mockRestore();
    }
  });

  it("publishes typing only for the signed-in profile in an accessible thread", async () => {
    const thread = {
      socialModuleChatId: "chat-1",
      socialModuleThreadId: "thread-1",
    };
    const checkThread = jest.fn();
    const assertChatAccess = jest.fn();
    const profilesToChats = {
      find: jest.fn().mockResolvedValue([{ id: "membership" }]),
    };
    const threadsToActions = {
      withTypingAction: jest.fn((_thread, _profile, callback) =>
        callback(null),
      ),
    };
    const app = createApp({
      customerWork: { assertChatAccess },
      isAuthorizedService: {
        getSubjectId: jest.fn().mockResolvedValue("subject-owner"),
      },
      socialModuleChatLifecycleAssertThreadBelongsToChat: checkThread,
      modules: { social: { profilesToChats, threadsToActions } },
    });
    const path = catalogPath.replace(
      "/openrouter/models",
      "/threads/thread-1/typing",
    );
    const body = new FormData();
    body.set(
      "data",
      JSON.stringify({
        active: false,
        sessionId: "123e4567-e89b-42d3-a456-426614174000",
      }),
    );
    const other = await app.request(path, {
      method: "POST",
      headers: await createHeaders("other-subject"),
      body,
    });
    expect(other.status).toBe(401);
    expect(checkThread).not.toHaveBeenCalled();
    const response = await app.request(path, {
      method: "POST",
      headers: await createHeaders("subject-owner"),
      body,
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: { active: false } });
    expect(checkThread).toHaveBeenCalledWith(thread);
    expect(assertChatAccess).toHaveBeenCalledWith({
      viewerProfileId: "profile-owned",
      subjectId: "subject-owner",
      chatId: "chat-1",
      threadId: "thread-1",
      edit: false,
    });
  });

  it("persists a customer's favorites with read access to the order chat", async () => {
    const assertChatAccess = jest.fn().mockResolvedValue(undefined);
    let savedValue: string | null = null;
    const kv = {
      get: jest.fn(async () => savedValue),
      set: jest.fn(async ({ value }: { value: string }) => {
        savedValue = value;
        return "OK";
      }),
    };
    const execute = ModelFavorites.prototype.execute;
    const run = jest
      .spyOn(ModelFavorites.prototype, "execute")
      .mockImplementation((context, next) =>
        execute.call(
          new ModelFavorites(
            {} as ConstructorParameters<typeof ModelFavorites>[0],
            async () => kv,
          ),
          context,
          next,
        ),
      );

    try {
      const app = createApp({
        customerWork: { assertChatAccess },
        isAuthorizedService: {
          getSubjectId: jest.fn().mockResolvedValue("subject-owner"),
        },
      });
      const path = catalogPath.replace("/models", "/model-favorites");
      const headers = await createHeaders("subject-owner");
      const data = { favoriteModelIds: ["openai/gpt-5.2"] };
      const saved = await app.request(path, {
        method: "PATCH",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ data }),
      });
      expect(saved.status).toBe(200);
      expect(kv.set).toHaveBeenCalledWith(
        expect.objectContaining({
          key: "subject-owner",
          value: JSON.stringify(data),
        }),
      );
      const restored = await app.request(path, { headers });
      expect(restored.status).toBe(200);
      expect(restored.headers.get("Cache-Control")).toBe("private, no-store");
      await expect(restored.json()).resolves.toEqual({ data });
      expect(kv.get).toHaveBeenCalledWith(
        expect.objectContaining({ key: "subject-owner" }),
      );
      expect(assertChatAccess).toHaveBeenCalledWith({
        viewerProfileId: "profile-owned",
        subjectId: "subject-owner",
        chatId: "chat-1",
        edit: false,
      });
      expect(assertChatAccess).not.toHaveBeenCalledWith(
        expect.objectContaining({ edit: true }),
      );
    } finally {
      run.mockRestore();
    }
  });

  it.each(["GET", "PATCH"])(
    "refuses cross-subject model favorites via %s",
    async (method) => {
      const assertChatAccess = jest.fn();
      const response = await createApp({
        customerWork: { assertChatAccess },
      }).request(catalogPath.replace("/models", "/model-favorites"), {
        method,
        headers: await createHeaders("other-subject"),
      });
      expect(response.status).toBe(401);
      expect(assertChatAccess).not.toHaveBeenCalled();
    },
  );

  /**
   * BDD Scenario
   * Given: a request without a token.
   * When: the catalog is requested.
   * Then: it is refused and OpenRouter is not asked.
   */
  it("When: no token is sent Then: refuses the request before OpenRouter", async () => {
    const response = await requestCatalog();

    expect(response.status).toBe(400);
    expect(mockChatModels).not.toHaveBeenCalled();
  });

  /**
   * BDD Scenario
   * Given: a token issued to another subject.
   * When: that subject requests the owner's catalog route.
   * Then: it is refused and OpenRouter is not asked.
   */
  it("When: another subject asks Then: refuses the request before OpenRouter", async () => {
    const response = await requestCatalog("subject-other");

    expect(response.status).toBe(401);
    expect(mockChatModels).not.toHaveBeenCalled();
  });

  /**
   * BDD Scenario
   * Given: the owner's token and a profile the owner is not linked to.
   * When: the catalog is requested through that profile.
   * Then: it is refused and OpenRouter is not asked.
   */
  it("When: the profile belongs to someone else Then: refuses the request before OpenRouter", async () => {
    mockSubjectsToSocialModuleProfilesFind.mockResolvedValue([]);

    const response = await requestCatalog("subject-owner");

    expect(response.status).toBe(404);
    expect(mockChatModels).not.toHaveBeenCalled();
  });

  /**
   * BDD Scenario
   * Given: the owner's token and a profile linked to the owner.
   * When: the catalog is requested.
   * Then: it answers the grouped OpenRouter catalog.
   */
  it("When: the owner asks through an owned profile Then: returns the catalog", async () => {
    const response = await requestCatalog("subject-owner");
    if (!response.ok)
      throw new Error(
        `Catalog returned ${response.status} ${await response.text()}`,
      );
    const body = await response.json();
    expect(mockChatModels).toHaveBeenCalledWith(
      "subject-owner",
      "profile-owned",
      "chat-1",
    );
    expect(body).toHaveProperty("data.groups[0].models", [
      expect.objectContaining({ id: OPEN_ROUTER_ASSISTANT_MODEL.id }),
    ]);
  });
});

describe.each([
  {
    path: "/telegram/bootstrap",
    data: { telegram: { fromId: "9", chatId: "9" } },
  },
  {
    path: "/telegram/storefront",
    data: {
      kind: "start",
      fromId: "9",
      chatId: "9",
      operationKey: "9f5bd751-6022-4595-9a9c-17c176a6bdbe",
      language: "ru",
    },
  },
])("Subject route $path", ({ path, data }) => {
  const service = {
    telegramBootstrap: jest.fn().mockResolvedValue({}),
    telegramStorefrontCustomer: jest.fn().mockResolvedValue({ id: "buyer" }),
    storefront: { dialog: jest.fn().mockResolvedValue({}) },
  };

  function request(headers: Record<string, string>) {
    const body = new FormData();
    body.set("data", JSON.stringify(data));
    return createApp(service).request(path, { method: "POST", headers, body });
  }

  it("requires the bot credential even when the caller has a valid session", async () => {
    const response = await request(await createHeaders("subject-owner"));
    expect(response.status).toBe(403);
  });

  it("accepts the bot credential without a buyer session", async () => {
    const response = await request({
      "X-RBAC-SECRET-KEY": "test-rbac-secret-key",
    });
    expect(response.status).toBe(200);
  });
});

const storeId = "15a00e14-8fc7-4720-a368-d1f051130e35";
const operationKey = "f008f910-9cfd-4995-9dbe-62169b8a19b5";
const buyerId = "cd090230-1d1b-40cb-a15a-768289d25cf3";
const productId = "cdcb7b47-a9bc-4ac7-a2d9-fa64f42f8160";
const offerId = "f4b655f5-dbd6-4911-9104-5c0ffcde82f8";
describe.each([
  {
    path: `/${buyerId}/ecommerce-module/stores/primary/conversations/dialog`,
    command: { turn: { kind: "start", language: "en", operationKey } },
  },
  {
    path: `/${buyerId}/stores/${storeId}/customer-work/products/${productId}/offers/${offerId}/cart`,
    command: { operationKey, selection: { quantity: 1 } },
  },
])("Buyer session $path", ({ path, command }) => {
  it("accepts a guest's own session and rejects missing, mismatched and revoked tokens", async () => {
    const execute = jest.fn().mockResolvedValue({});
    const getSubjectId = jest.fn().mockResolvedValue(buyerId);
    const app = createApp({
      isAuthorizedService: { getSubjectId },
      storefront: {
        ensureStorefrontAccess: jest.fn().mockResolvedValue(undefined),
      },
      storefrontDialog: { execute },
      customerWork: {
        execute,
        assertOfferScope: jest.fn().mockResolvedValue(undefined),
      },
    });

    async function request(subjectId?: string) {
      return app.request(path, {
        method: "POST",
        headers: {
          ...(await createHeaders(subjectId)),
          "content-type": "application/json",
        },
        body: JSON.stringify(command),
      });
    }

    expect((await request()).ok).toBe(false);
    expect((await request("other")).status).toBe(401);
    getSubjectId.mockRejectedValueOnce(
      new Error("Authentication error. Token revoked"),
    );
    expect((await request(buyerId)).status).toBe(401);
    expect(execute).not.toHaveBeenCalled();

    const response = await request(buyerId);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(execute).toHaveBeenCalledTimes(1);
    const swapped = await app.request(path, {
      method: "POST",
      headers: {
        ...(await createHeaders(buyerId)),
        "content-type": "application/json",
      },
      body: JSON.stringify({ ...command, operation: "approve-budget" }),
    });
    expect(swapped.status).toBeGreaterThanOrEqual(400);
    expect(execute).toHaveBeenCalledTimes(1);
  });
});

it.each(["PATCH", "DELETE"])(
  "protects the buyer note for %s on the same path",
  async (method) => {
    const taskId = crypto.randomUUID(),
      sourceId = crypto.randomUUID();
    const path = `/${buyerId}/stores/${storeId}/customer-work/tasks/${taskId}/notes/${sourceId}`;
    const execute = jest.fn().mockResolvedValue({ taskId });
    const taskForCustomer = jest.fn().mockResolvedValue({ id: taskId });
    const app = createApp({ customerWork: { execute, taskForCustomer } });
    const write = async (id: string) =>
      app.request(
        method === "DELETE" ? path + "?operationKey=" + operationKey : path,
        {
          method,
          headers: {
            ...(await createHeaders(id)),
            "content-type": "application/json",
          },
          body:
            method === "DELETE"
              ? undefined
              : JSON.stringify({ operationKey, text: "My note" }),
        },
      );
    expect((await write(crypto.randomUUID())).status).toBe(401);
    taskForCustomer.mockRejectedValueOnce(
      new Error("Not Found error. This task is unavailable"),
    );
    expect((await write(buyerId)).status).toBe(404);
    expect(execute).not.toHaveBeenCalled();
    expect((await write(buyerId)).status).toBe(200);
    expect(execute).toHaveBeenCalledTimes(1);
  },
);

it("rejects a revoked CRM submitter's token alongside a valid operator credential", async () => {
  const crmModuleFormRequestCreate = jest.fn();
  const getSubjectId = jest
    .fn()
    .mockRejectedValue(new Error("Authentication error. Token revoked"));
  const app = createApp({
    crmModuleFormRequestCreate,
    isAuthorizedService: { getSubjectId },
  });
  const body = new FormData();
  body.set(
    "data",
    JSON.stringify({ submissionId: crypto.randomUUID(), steps: [] }),
  );

  const response = await app.request(
    `/buyer/crm-module/form/${crypto.randomUUID()}/request`,
    {
      method: "POST",
      headers: {
        ...(await createHeaders("buyer")),
        "X-RBAC-SECRET-KEY": "test-rbac-secret-key",
      },
      body,
    },
  );

  expect(response.status).toBe(401);
  expect(await response.text()).toContain("Token revoked");
  expect(crmModuleFormRequestCreate).not.toHaveBeenCalled();
});

const checkoutSubjectId = "subject-owner";

describe.each([
  {
    name: "order checkout",
    route: `/${checkoutSubjectId}/ecommerce-module/orders/checkout`,
    data: {
      provider: "dummy",
      email: "owner@example.test",
      ecommerceModule: {
        orders: [{ id: "00000000-0000-4000-8000-000000000001" }],
      },
    },
    lookup: "findById" as const,
  },
  {
    name: "product checkout",
    route: `/${checkoutSubjectId}/ecommerce-module/products/product-1/checkout`,
    data: {
      provider: "dummy",
      email: "owner@example.test",
      storeId: "store-1",
    },
    lookup: "ecommerceProductCheckout" as const,
  },
])("Given: the Subject $name route", ({ route, data, lookup }) => {
  function createService() {
    return {
      findById: jest.fn().mockResolvedValue(null),
      ecommerceProductCheckout: jest
        .fn()
        .mockRejectedValue(new Error("Not Found error. No product")),
    };
  }

  function requestCheckout(
    service: ReturnType<typeof createService>,
    headers: Record<string, string>,
  ) {
    const body = new FormData();
    body.set("data", JSON.stringify(data));
    return createApp(service).request(route, { method: "POST", headers, body });
  }

  it.each<{ name: string; headers: Record<string, string> }>([
    { name: "no credential", headers: {} },
    {
      name: "only the operator secret",
      headers: { "X-RBAC-SECRET-KEY": "test-rbac-secret-key" },
    },
  ])(
    "When: the client sends $name Then: refuses checkout before the handler",
    async ({ headers }) => {
      const service = createService();
      const response = await requestCheckout(service, { ...headers });

      expect(response.status).toBe(400);
      expect(service[lookup]).not.toHaveBeenCalled();
    },
  );

  it.each([
    {
      name: "another subject's access token",
      subjectId: "subject-other",
      type: "access" as const,
    },
    {
      name: "the owner's refresh token",
      subjectId: checkoutSubjectId,
      type: "refresh" as const,
    },
  ])(
    "When: the client sends $name Then: refuses checkout before the handler",
    async ({ subjectId, type }) => {
      const service = createService();
      const token = await signJwt(
        { subjectId, type, lifetimeInSeconds: 60 },
        "test-jwt-secret",
      );
      const response = await requestCheckout(service, {
        Authorization: `Bearer ${token}`,
      });

      expect(response.status).toBe(401);
      expect(service[lookup]).not.toHaveBeenCalled();
    },
  );

  it("When: the owner sends an access token Then: the handler looks up that Subject's checkout", async () => {
    const service = createService();
    const token = await signJwt(
      { subjectId: checkoutSubjectId, type: "access", lifetimeInSeconds: 60 },
      "test-jwt-secret",
    );
    const response = await requestCheckout(service, {
      Authorization: `Bearer ${token}`,
    });

    expect(response.status).toBe(404);
    expect(service[lookup]).toHaveBeenCalledWith(
      expect.objectContaining({ id: checkoutSubjectId }),
    );
  });
});

describe("Given: the order lines route of a subject", () => {
  const ordersToProductsPath =
    "/subject-owner/ecommerce-module/orders-to-products";
  const mockEcommerceOrdersToProductsList = jest.fn();

  async function requestOrdersToProducts(subjectId?: string) {
    return createApp({
      ecommerceOrdersToProductsList: mockEcommerceOrdersToProductsList,
    }).request(ordersToProductsPath, {
      headers: await createHeaders(subjectId),
    });
  }

  beforeEach(() => {
    mockEcommerceOrdersToProductsList.mockReset();
    mockEcommerceOrdersToProductsList.mockResolvedValue([
      {
        id: "line-1",
        orderId: "order-1",
        productId: "product-1",
        quantity: 1,
        total: [],
      },
    ]);
  });

  /**
   * BDD Scenario
   * Given: a request without a token.
   * When: the lines of the owner's orders are requested.
   * Then: it is refused and no line is read.
   */
  it("When: no token is sent Then: refuses the request before reading lines", async () => {
    const response = await requestOrdersToProducts();

    expect(response.status).toBe(400);
    expect(mockEcommerceOrdersToProductsList).not.toHaveBeenCalled();
  });

  /**
   * BDD Scenario
   * Given: a token issued to another subject.
   * When: that subject requests the owner's order lines.
   * Then: it is refused and no line is read.
   */
  it("When: another subject asks Then: refuses the request before reading lines", async () => {
    const response = await requestOrdersToProducts("subject-other");

    expect(response.status).toBe(401);
    expect(mockEcommerceOrdersToProductsList).not.toHaveBeenCalled();
  });

  it("requires the owner's JWT even when the operator header is present", async () => {
    const response = await createApp({
      ecommerceOrdersToProductsList: mockEcommerceOrdersToProductsList,
    }).request(ordersToProductsPath, {
      headers: { "X-RBAC-SECRET-KEY": "test-rbac-secret-key" },
    });
    expect(response.status).toBe(400);
    expect(mockEcommerceOrdersToProductsList).not.toHaveBeenCalled();
  });

  /**
   * BDD Scenario
   * Given: the owner's token.
   * When: the owner requests the lines of its orders.
   * Then: the lines of that subject are read and answered.
   */
  it("When: the owner asks Then: returns the lines of its orders", async () => {
    const response = await requestOrdersToProducts("subject-owner");
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(mockEcommerceOrdersToProductsList).toHaveBeenCalledWith(
      expect.objectContaining({ id: "subject-owner" }),
    );
    expect(body).toHaveProperty("data", [
      expect.objectContaining({ id: "line-1" }),
    ]);
  });
});
