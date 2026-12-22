/**
 * BDD Suite: OAuth callback redirect and exchange-code handling.
 *
 * Given: a valid, unconsumed OAuth state row exists for a completed Google sign-in.
 * When: the callback service builds its result.
 * Then: the redirect URL stays on the host origin and carries no exchange code.
 */

let mockGoogleSecret = "test-google-client-secret";
const mockActionFindById = jest.fn();
const mockActionCreate = jest.fn();
const mockActionConsume = jest.fn();
const mockSubjectsToActionsCreate = jest.fn();
const mockResolve = jest.fn();

jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  API_SERVICE_URL: "https://api.example",
  NEXT_PUBLIC_HOST_SERVICE_URL: "https://host.example",
  RBAC_OAUTH_EXCHANGE_CODE_IN_QUERY: false,
  RBAC_OAUTH_EXCHANGE_LIFETIME_IN_SECONDS: 120,
  RBAC_OAUTH_GOOGLE_CLIENT_ID: "test-google-client-id",
  get RBAC_OAUTH_GOOGLE_CLIENT_SECRET() {
    return mockGoogleSecret;
  },
  RBAC_OAUTH_GOOGLE_REDIRECT_URI: "",
  RBAC_OAUTH_SUCCESS_REDIRECT_PATH: "/",
  RBAC_SECRET_KEY: "test-rbac-secret",
}));

jest.mock("@sps/rbac/models/action/sdk/server", () => ({
  api: {
    findById: (...args: unknown[]) => mockActionFindById(...args),
    create: (...args: unknown[]) => mockActionCreate(...args),
    consume: (...args: unknown[]) => mockActionConsume(...args),
  },
}));

jest.mock("@sps/rbac/relations/subjects-to-actions/sdk/server", () => ({
  api: {
    create: (...args: unknown[]) => mockSubjectsToActionsCreate(...args),
  },
}));

jest.mock("../../../../startup/authentication/oauth/google-account", () => ({
  Service: class {
    resolve = mockResolve;
  },
}));
import { Service } from "./index";

const exchangeActionId = "action-exchange";

function createStateAction(props?: {
  redirectTo?: string | null;
  consumedAt?: string | null;
}) {
  return {
    id: "action-state",
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
    consumedAt: null,
    payload: {
      type: "oauth-state",
      oauth: {
        provider: "google",
        flow: "signin",
        sourceSubjectId: null,
        redirectTo: props?.redirectTo ?? "/landing",
        consumedAt: props?.consumedAt ?? null,
      },
    },
  };
}

function mockGoogleProfileResponses(profile: Record<string, unknown> = {}) {
  jest
    .spyOn(global, "fetch")
    .mockReset()
    .mockResolvedValueOnce(
      Response.json({ access_token: "google-access-token" }),
    )
    .mockResolvedValueOnce(
      Response.json({
        sub: "google-account-id",
        email: "person@example.com",
        email_verified: true,
        name: "Person",
        ...profile,
      }),
    );
}

async function executeCallback() {
  const service = new Service({} as any, {} as any);

  return service.execute({
    provider: "google",
    state: "action-state",
    code: "google-authorization-code",
  });
}

describe("Given: a completed Google sign-in returns to the callback", () => {
  beforeEach(() => {
    jest.clearAllMocks();

    mockGoogleProfileResponses();

    mockActionFindById.mockResolvedValue(createStateAction());
    mockActionConsume.mockImplementation(async (props: any) => ({
      id: props.id,
    }));
    mockActionCreate.mockResolvedValue({ id: exchangeActionId });
    mockSubjectsToActionsCreate.mockResolvedValue({ id: "subject-action" });
    mockResolve.mockResolvedValue({ subjectId: "subject-new" });
  });

  afterEach(() => jest.restoreAllMocks());

  it("keeps a live state usable until the Google credentials are configured", async () => {
    mockGoogleSecret = "";
    try {
      expect((await executeCallback()).redirectUrl).toContain(
        "oauth_profile_failed",
      );
      expect(mockActionConsume).not.toHaveBeenCalled();
      expect(global.fetch).not.toHaveBeenCalled();
    } finally {
      mockGoogleSecret = "test-google-client-secret";
    }
    await expect(executeCallback()).resolves.toMatchObject({
      exchangeCode: exchangeActionId,
    });
  });

  it.each([
    [{ email: "person@gmail.com" }, true],
    [{ email: "person@work.example", hd: "work.example" }, true],
    [{ email: "person@gmail.com", email_verified: "true" }, false],
    [{ email: undefined, hd: "work.example" }, false],
  ] as const)(
    "checks the address and strict verification flag for %j",
    async (profile, expected) => {
      mockGoogleProfileResponses(profile);
      await executeCallback();
      expect(mockResolve).toHaveBeenCalledWith(
        expect.objectContaining({ emailVerified: expected }),
        expect.anything(),
      );
    },
  );

  it("treats a third-party Google mailbox as unverified, even with email_verified", async () => {
    await executeCallback();
    expect(mockResolve).toHaveBeenCalledWith(
      expect.objectContaining({ emailVerified: false }),
      expect.anything(),
    );
  });

  it("returns a link result without exchanging the owner's session in the redirecting browser", async () => {
    const state = createStateAction();
    Object.assign(state.payload.oauth, {
      flow: "link",
      sourceSubjectId: "subject-new",
    });
    mockActionFindById.mockResolvedValue(state);
    const result = await executeCallback();
    expect(new URL(result.redirectUrl).searchParams.get("oauthLinked")).toBe(
      "google",
    );
    expect(result.exchangeCode).toBeUndefined();
    expect(mockActionCreate).not.toHaveBeenCalled();
  });

  /**
   * BDD Scenario: the stored target is a path on the host.
   *
   * Given: the state row carries a same-origin path.
   * When: the callback builds its result.
   * Then: the browser is sent to that path on the host origin.
   */
  it("builds a redirect on the host origin", async () => {
    const result = await executeCallback();

    expect(new URL(result.redirectUrl).origin).toBe("https://host.example");
    expect(new URL(result.redirectUrl).pathname).toBe("/landing");
    expect(result.redirectPath).toBe("/landing");
  });

  /**
   * BDD Scenario: the redirect URL is not a credential carrier.
   *
   * Given: an exchange code was created for the signed-in subject.
   * When: the redirect URL is built.
   * Then: the code appears nowhere in it.
   */
  it("does not put the exchange code in the redirect URL", async () => {
    const result = await executeCallback();

    expect(new URL(result.redirectUrl).searchParams.get("code")).toBeNull();
    expect(result.redirectUrl).not.toContain(exchangeActionId);
  });

  /**
   * BDD Scenario: the code reaches the controller out of band.
   *
   * Given: the callback created an exchange action.
   * When: the result is returned.
   * Then: the code is a separate field, and the landing page is marked so it
   * knows a code is waiting.
   */
  it("returns the exchange code as a separate field", async () => {
    const result = await executeCallback();

    expect(result.exchangeCode).toBe(exchangeActionId);
    expect(new URL(result.redirectUrl).searchParams.get("oauthExchange")).toBe(
      "google",
    );
  });

  /**
   * BDD Scenario: a row written before redirect validation existed.
   *
   * Given: the state row carries an authority-relative target.
   * When: the callback builds its result.
   * Then: the browser goes to the default on the host origin instead.
   */
  it("redirects to the default when the stored target is off-origin", async () => {
    mockActionFindById.mockResolvedValue(
      createStateAction({ redirectTo: "//evil.example/steal" }),
    );

    const result = await executeCallback();

    expect(new URL(result.redirectUrl).origin).toBe("https://host.example");
    expect(result.redirectPath).toBe("/");
  });

  /**
   * BDD Scenario: the state was already used.
   *
   * Given: the state row carries the mark left by the previous implementation.
   * When: the callback runs.
   * Then: it answers with the consumed error and issues no code.
   */
  it("returns the consumed error result when the state row is already consumed", async () => {
    mockActionFindById.mockResolvedValue(
      createStateAction({ consumedAt: new Date().toISOString() }),
    );

    const result = await executeCallback();

    expect(new URL(result.redirectUrl).searchParams.get("oauthError")).toBe(
      "oauth_state_consumed",
    );
    expect(result.exchangeCode).toBeUndefined();
    expect(mockActionConsume).not.toHaveBeenCalled();
  });

  /**
   * BDD Scenario: two callbacks race on one state.
   *
   * Given: the conditional consume finds no unconsumed row, because the other
   * request claimed it first.
   * When: the callback runs.
   * Then: it answers with the consumed error and never fetches the profile.
   */
  it("returns the consumed error result when the conditional consume claims nothing", async () => {
    mockActionConsume.mockResolvedValue(undefined);

    const result = await executeCallback();

    expect(new URL(result.redirectUrl).searchParams.get("oauthError")).toBe(
      "oauth_state_consumed",
    );
    expect(result.exchangeCode).toBeUndefined();
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it.each([null, "invalid", new Date(0)])(
    "rejects a state without future expiry (%s) before claiming it",
    async (expiresAt) => {
      mockActionFindById.mockResolvedValue({
        ...createStateAction(),
        expiresAt,
      });

      const result = await executeCallback();

      expect(new URL(result.redirectUrl).searchParams.get("oauthError")).toBe(
        "oauth_state_expired",
      );
      expect(mockActionConsume).not.toHaveBeenCalled();
      expect(global.fetch).not.toHaveBeenCalled();
    },
  );

  it("claims the state row while it is unconsumed and unexpired", async () => {
    await executeCallback();

    const [claim] = mockActionConsume.mock.calls[0];

    expect(claim.id).toBe("action-state");
    expect(claim.filters).toEqual({
      and: [
        {
          column: "consumedAt",
          method: "isNull",
        },
        {
          column: "expiresAt",
          method: "gt",
          value: claim.data.consumedAt,
        },
      ],
    });
    expect(claim.data.consumedAt).toEqual(expect.any(String));
    expect(claim.data.payload.oauth.consumedAt).toEqual(expect.any(String));
  });
});
