/**
 * BDD Suite: Registration HTTP requests.
 * Given: a visitor, an owner session or a server-verified operator.
 * When: the client requests or confirms a code.
 * Then: the server derives the principal from the session and returns only the intended result.
 */
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { RBAC_PRIVILEGED_CONTEXT_KEY } from "@sps/shared-utils";
import { Handler } from ".";

const registrationPath = "/authentication/email-and-password/registration";
const registration = {
  login: "test@example.com",
  password: "example-password",
  challengeId: "2f34e42b-7ecb-4ee5-9535-c7213d62ca60",
  code: "031502",
};
const issued = {
  challengeId: registration.challengeId,
  retryAfterSeconds: 60,
  expiresInSeconds: 600,
};
const tokens = { jwt: "test-jwt", refresh: "test-refresh" };

function createApp(operator = false) {
  const service = {
    me: jest.fn().mockResolvedValue({ id: "visitor" }),
    authenticationEmailAndPasswordRegistrationCode: jest
      .fn()
      .mockResolvedValue(issued),
    authenticationLoginAndPassowrd: jest.fn().mockResolvedValue(tokens),
  };
  const handler = new Handler(service as unknown as Handler["service"]);
  const app = new Hono<{
    Variables: { [RBAC_PRIVILEGED_CONTEXT_KEY]: boolean };
  }>();
  if (operator) {
    app.use("*", async (c, next) => {
      c.set(RBAC_PRIVILEGED_CONTEXT_KEY, true);
      await next();
    });
  }
  app.onError((error, c) => {
    if (error instanceof HTTPException) {
      return c.json({ error: error.message }, error.status);
    }
    throw error;
  });
  app.post(registrationPath, (c, next) => handler.execute(c, next));
  app.post(registrationPath + "/code", (c) => handler.requestCode(c));
  return { app, service };
}

function post(
  app: ReturnType<typeof createApp>["app"],
  stage: "" | "/code",
  formData?: unknown,
  token?: string,
) {
  const body = new FormData();
  if (formData !== undefined) {
    body.set(
      "data",
      typeof formData === "string" ? formData : JSON.stringify(formData),
    );
  }
  return app.request(registrationPath + stage, {
    method: "POST",
    body,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
}

it("gets the visitor Subject from the verified session and ignores a body Subject ID", async () => {
  const { app, service } = createApp();
  const response = await post(
    app,
    "",
    { ...registration, subjectId: "foreign-account" },
    "visitor-access-token",
  );

  expect(service.me).toHaveBeenCalledWith({ token: "visitor-access-token" });
  expect(service.authenticationLoginAndPassowrd).toHaveBeenCalledWith({
    type: "registration",
    subjectId: "visitor",
    emailVerifiedByOperator: false,
    roles: [],
    data: { ...registration, purpose: "registration" },
  });
  expect(response.status).toBe(201);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(response.headers.get("set-cookie")).toBeNull();
  expect(await response.json()).toEqual({ data: tokens });
});

const credentials = {
  login: registration.login,
  password: registration.password,
};

it("accepts credentials alone only in a verified operator request", async () => {
  const { app, service } = createApp(true);
  const response = await post(app, "", credentials);
  expect(response.status).toBe(201);
  expect(service.authenticationLoginAndPassowrd).toHaveBeenCalledWith({
    type: "registration",
    data: { ...credentials, purpose: "registration" },
    emailVerifiedByOperator: true,
    roles: [],
    subjectId: undefined,
  });
  expect(response.headers.get("cache-control")).toBe("no-store");
});

it.each([
  { challengeId: registration.challengeId },
  { code: registration.code },
  { purpose: "add-password" },
  { password: "short" },
  { roles: [{ slug: "admin" }] },
])(
  "does not accept an invalid operator registration with %j",
  async (extra) => {
    const { app, service } = createApp(true);
    const response = await post(app, "", { ...credentials, ...extra });
    expect(response.status).toBe(400);
    expect(service.authenticationLoginAndPassowrd).not.toHaveBeenCalled();
  },
);

it("keeps the code requirement when an operator also passes a visitor session", async () => {
  const { app } = createApp(true);
  const response = await post(app, "", credentials, "visitor-access-token");
  expect(response.status).toBe(400);
});

it("returns only code challenge metadata and normalizes the email address", async () => {
  const { app, service } = createApp();
  service.authenticationEmailAndPasswordRegistrationCode.mockResolvedValue({
    ...issued,
    jwt: "unexpected-token",
  });
  const roles = [{ slug: "member" }];
  const previousChallengeId = registration.challengeId;
  const response = await post(app, "/code", {
    login: "  TEST@example.com ",
    previousChallengeId,
    language: "ru-RU",
    roles,
    subjectId: "foreign-account",
  });

  expect(service.me).not.toHaveBeenCalled();
  expect(service.authenticationLoginAndPassowrd).not.toHaveBeenCalled();
  expect(
    service.authenticationEmailAndPasswordRegistrationCode,
  ).toHaveBeenCalledWith({
    data: {
      login: registration.login,
      previousChallengeId,
      language: "ru-RU",
      purpose: "registration",
      roles,
    },
    roles,
    subjectId: undefined,
  });
  expect(response.status).toBe(202);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(response.headers.get("set-cookie")).toBeNull();
  expect(await response.json()).toEqual({ data: issued });
});

it.each(["", "/code"] as const)(
  "rejects an invalid session before invoking the registration service on %s",
  async (stage) => {
    const { app, service } = createApp();
    service.me.mockResolvedValue(null);
    const response = await post(app, stage, registration, "invalid");

    expect(response.status).toBe(401);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(
      service.authenticationEmailAndPasswordRegistrationCode,
    ).not.toHaveBeenCalled();
    expect(service.authenticationLoginAndPassowrd).not.toHaveBeenCalled();
  },
);

it("uses the verified Subject for add-password and requires a session", async () => {
  const { app, service } = createApp();
  const data = { login: registration.login, purpose: "add-password" };
  const unauthenticated = await post(app, "/code", data);
  expect(unauthenticated.status).toBe(401);
  expect(
    service.authenticationEmailAndPasswordRegistrationCode,
  ).not.toHaveBeenCalled();

  const authenticated = await post(app, "/code", data, "account-access-token");
  expect(authenticated.status).toBe(202);
  expect(
    service.authenticationEmailAndPasswordRegistrationCode,
  ).toHaveBeenCalledWith({
    data,
    roles: [],
    subjectId: "visitor",
  });
});

it.each([35, 36])(
  "enforces a 35-character bound for the code delivery language (%s characters)",
  async (length) => {
    const { app, service } = createApp();
    const data = { login: registration.login, language: "a".repeat(length) };
    const response = await post(app, "/code", data);

    if (length === 36) {
      expect(response.status).toBe(400);
      expect(
        service.authenticationEmailAndPasswordRegistrationCode,
      ).not.toHaveBeenCalled();
    } else {
      expect(response.status).toBe(202);
      expect(
        service.authenticationEmailAndPasswordRegistrationCode,
      ).toHaveBeenCalledWith(
        expect.objectContaining({ data: { ...data, purpose: "registration" } }),
      );
    }
  },
);

it.each([
  ["a missing body", undefined],
  ["malformed JSON", "{"],
  ["no proof", { login: registration.login, password: registration.password }],
  [
    "client-supplied operator approval",
    {
      ...credentials,
      emailVerifiedByOperator: true,
      emailVerifiedAt: "2026-01-01",
    },
  ],
  ["a malformed code", { ...registration, code: 31502 }],
  ["a short password", { ...registration, password: "short" }],
  [
    "a password greater than 72 bytes",
    { ...registration, password: "é".repeat(37) },
  ],
])(
  "returns 400 with %s before attempting registration",
  async (_case, data) => {
    const { app, service } = createApp();
    const response = await post(app, "", data);

    expect(response.status).toBe(400);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(service.authenticationLoginAndPassowrd).not.toHaveBeenCalled();
  },
);

it("returns the service resend cooldown with Retry-After", async () => {
  const { app, service } = createApp();
  service.authenticationEmailAndPasswordRegistrationCode.mockRejectedValue(
    Object.assign(new HTTPException(429), { retryAfterSeconds: 24 }),
  );
  const response = await post(app, "/code", { login: registration.login });

  expect(response.status).toBe(429);
  expect(response.headers.get("retry-after")).toBe("24");
  expect(response.headers.get("cache-control")).toBe("no-store");
});
