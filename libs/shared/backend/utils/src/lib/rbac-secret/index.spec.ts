/**
 * BDD Suite: RBAC secret reading and comparison.
 *
 * Given: a deployment whose RBAC_SECRET_KEY may be set, empty or absent.
 * When: a caller-supplied secret is read from a request and compared against it.
 * Then: only the X-RBAC-SECRET-KEY header is read, only an exact match passes,
 *       and an unconfigured deployment refuses every caller instead of
 *       accepting an empty one.
 */

let mockConfiguredSecret: string | undefined;

jest.mock("@sps/shared-utils", () => ({
  get RBAC_SECRET_KEY() {
    return mockConfiguredSecret;
  },
}));

import { Hono } from "hono";
import { rbacSecretMatches, readRbacSecret } from "./index";

const CONFIGURED_SECRET = "configured-operator-secret";

function createSecretReadingApp() {
  const app = new Hono();

  app.get("/", (c) => {
    return c.json({ secret: readRbacSecret(c) ?? null });
  });

  return app;
}

describe("Given: a caller presents the operator credential", () => {
  beforeEach(() => {
    mockConfiguredSecret = CONFIGURED_SECRET;
  });

  /**
   * BDD Scenario: the caller holds the configured secret.
   *
   * Given: a deployment with RBAC_SECRET_KEY set.
   * When: the caller presents exactly that value.
   * Then: the comparison passes.
   */
  it("accepts a secret that matches the configured value", () => {
    expect(rbacSecretMatches(CONFIGURED_SECRET)).toBe(true);
  });

  /**
   * BDD Scenario: a near miss of the same length.
   *
   * Given: a deployment with RBAC_SECRET_KEY set.
   * When: the caller presents a value differing in a single byte.
   * Then: the comparison fails.
   */
  it("rejects a secret of the same length that differs in one byte", () => {
    const nearMiss = `${CONFIGURED_SECRET.slice(0, -1)}X`;

    expect(nearMiss).toHaveLength(CONFIGURED_SECRET.length);
    expect(rbacSecretMatches(nearMiss)).toBe(false);
  });

  /**
   * BDD Scenario: a candidate of a different length.
   *
   * Given: a deployment with RBAC_SECRET_KEY set.
   * When: the caller presents a shorter or longer value.
   * Then: the comparison fails instead of throwing, because timingSafeEqual
   *       rejects buffers of unequal size.
   */
  it("rejects a secret of a different length without throwing", () => {
    expect(() => rbacSecretMatches("short")).not.toThrow();
    expect(rbacSecretMatches("short")).toBe(false);
    expect(rbacSecretMatches(`${CONFIGURED_SECRET}-and-more`)).toBe(false);
  });

  /**
   * BDD Scenario: no credential at all.
   *
   * Given: a deployment with RBAC_SECRET_KEY set.
   * When: the caller presents nothing.
   * Then: the comparison fails.
   */
  it("rejects an absent, null or empty caller secret", () => {
    expect(rbacSecretMatches()).toBe(false);
    expect(rbacSecretMatches(undefined)).toBe(false);
    expect(rbacSecretMatches(null)).toBe(false);
    expect(rbacSecretMatches("")).toBe(false);
  });
});

describe("Given: a deployment configured no operator credential", () => {
  /**
   * BDD Scenario: RBAC_SECRET_KEY is absent.
   *
   * Given: a deployment that never set the variable.
   * When: any caller is compared against it.
   * Then: every caller is refused, including one presenting nothing.
   */
  it("refuses every caller when the secret is unset", () => {
    mockConfiguredSecret = undefined;

    expect(rbacSecretMatches("any-value")).toBe(false);
    expect(rbacSecretMatches("")).toBe(false);
    expect(rbacSecretMatches(undefined)).toBe(false);
  });

  /**
   * BDD Scenario: RBAC_SECRET_KEY is the empty string.
   *
   * Given: a deployment that set the variable to an empty value.
   * When: a caller presents the same empty value.
   * Then: the caller is still refused, so an empty secret opens nothing.
   */
  it("refuses every caller when the secret is the empty string", () => {
    mockConfiguredSecret = "";

    expect(rbacSecretMatches("")).toBe(false);
    expect(rbacSecretMatches("any-value")).toBe(false);
  });
});

describe("Given: a caller supplies its own configured operator credential", () => {
  beforeEach(() => {
    mockConfiguredSecret = CONFIGURED_SECRET;
  });

  it("uses the explicitly configured credential instead of the API configuration", () => {
    const options = { configuredSecret: "separate-operator-secret" };
    expect(rbacSecretMatches("separate-operator-secret", options)).toBe(true);
    expect(rbacSecretMatches(CONFIGURED_SECRET, options)).toBe(false);
  });

  it.each([undefined, null, ""])(
    "rejects the API credential when the explicit configuration is %p",
    (configuredSecret) => {
      expect(rbacSecretMatches(CONFIGURED_SECRET, { configuredSecret })).toBe(
        false,
      );
      expect(rbacSecretMatches(undefined, { configuredSecret })).toBe(false);
    },
  );
});

describe("Given: a request carries the credential in a header or a cookie", () => {
  beforeEach(() => {
    mockConfiguredSecret = CONFIGURED_SECRET;
  });

  /**
   * BDD Scenario: the header carries the credential.
   *
   * Given: a request with an X-RBAC-SECRET-KEY header.
   * When: the credential is read from the request.
   * Then: the header value is returned.
   */
  it("reads the credential from the X-RBAC-SECRET-KEY header", async () => {
    const response = await createSecretReadingApp().request("/", {
      headers: { "X-RBAC-SECRET-KEY": CONFIGURED_SECRET },
    });

    await expect(response.json()).resolves.toEqual({
      secret: CONFIGURED_SECRET,
    });
  });

  /**
   * BDD Scenario: only a cookie carries the credential.
   *
   * Given: a request with an rbac.secret-key cookie holding the configured
   *        secret and no header.
   * When: the credential is read from the request.
   * Then: nothing is returned, because the secret is accepted only from a
   *       service header and never from a browser cookie.
   */
  it("ignores an rbac.secret-key cookie when no header is sent", async () => {
    const response = await createSecretReadingApp().request("/", {
      headers: { Cookie: `rbac.secret-key=${CONFIGURED_SECRET}` },
    });

    await expect(response.json()).resolves.toEqual({ secret: null });
  });

  /**
   * BDD Scenario: both sources are present.
   *
   * Given: a request whose header and cookie disagree.
   * When: the credential is read from the request.
   * Then: the header value is returned.
   */
  it("reads the header when a cookie is present as well", async () => {
    const response = await createSecretReadingApp().request("/", {
      headers: {
        "X-RBAC-SECRET-KEY": CONFIGURED_SECRET,
        Cookie: "rbac.secret-key=cookie-secret",
      },
    });

    await expect(response.json()).resolves.toEqual({
      secret: CONFIGURED_SECRET,
    });
  });

  /**
   * BDD Scenario: neither source is present.
   *
   * Given: a request with no credential.
   * When: the credential is read from the request.
   * Then: nothing is returned.
   */
  it("returns nothing when the request carries no credential", async () => {
    const response = await createSecretReadingApp().request("/");

    await expect(response.json()).resolves.toEqual({ secret: null });
  });
});
