/**
 * BDD Suite: MCP HTTP connection credentials.
 *
 * Given: an MCP process with optional operator authentication and its own environment.
 * When: a connection supplies an OAuth bearer, an operator key or no credentials.
 * Then: OAuth has priority, the enabled fallback checks the current environment,
 * and only the configured unauthenticated mode admits an anonymous connection.
 */
import type { IncomingMessage } from "node:http";
import { getRequestAuth } from "./http-auth";

const mockVerifyMcpAccessToken = jest.fn();
jest.mock("./oauth", () => ({
  verifyMcpAccessToken: (...args: unknown[]) =>
    mockVerifyMcpAccessToken(...args),
}));
jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  RBAC_SECRET_KEY: "api-import-secret",
}));

const CONFIGURED_SECRET = "mcp-operator-secret";

function request(headers: IncomingMessage["headers"] = {}) {
  return getRequestAuth({ headers } as IncomingMessage);
}

describe("MCP HTTP connection authentication", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    mockVerifyMcpAccessToken.mockReset();
    process.env = {
      ...originalEnv,
      RBAC_SECRET_KEY: CONFIGURED_SECRET,
      MCP_SERVICE_ALLOW_RBAC_SECRET_FALLBACK: "true",
      MCP_SERVICE_AUTH_REQUIRED: "true",
    };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it("accepts the operator header against the configured MCP environment", async () => {
    expect(await request({ "x-rbac-secret-key": CONFIGURED_SECRET })).toEqual({
      ok: true,
      token: "rbac-secret-key",
      clientId: "rbac-secret-key",
      scopes: ["mcp:content"],
      rbacSecretKey: CONFIGURED_SECRET,
    });
  });

  it("reads the current environment for each connection", async () => {
    process.env.RBAC_SECRET_KEY = "new-mcp-operator-secret";
    expect(
      await request({ "x-rbac-secret-key": CONFIGURED_SECRET }),
    ).toMatchObject({ ok: false });
    expect(
      await request({ "x-rbac-secret-key": "new-mcp-operator-secret" }),
    ).toMatchObject({
      ok: true,
      rbacSecretKey: "new-mcp-operator-secret",
    });
  });

  it.each([undefined, ""])(
    "does not accept an imported API credential when the MCP configuration is %p",
    async (configured) => {
      if (configured === undefined) {
        delete process.env.RBAC_SECRET_KEY;
      } else {
        process.env.RBAC_SECRET_KEY = configured;
      }
      expect(
        await request({ "x-rbac-secret-key": "api-import-secret" }),
      ).toMatchObject({ ok: false });
      expect(await request()).toMatchObject({ ok: false });
    },
  );

  it.each([
    ["wrong header", { "x-rbac-secret-key": "wrong-secret" }],
    ["empty header", { "x-rbac-secret-key": "" }],
    ["cookie only", { cookie: `rbac.secret-key=${CONFIGURED_SECRET}` }],
  ] as const)("refuses %s", async (_name, headers) => {
    expect(await request(headers)).toMatchObject({ ok: false });
  });

  it("refuses the matching key when the operator fallback is disabled", async () => {
    process.env.MCP_SERVICE_ALLOW_RBAC_SECRET_FALLBACK = "false";
    expect(await request({ "x-rbac-secret-key": CONFIGURED_SECRET })).toEqual({
      ok: false,
      message:
        "Authentication error. Provide Authorization: Bearer <mcp_access_token>",
    });
  });

  it("uses the verified OAuth subject when both credentials are present", async () => {
    mockVerifyMcpAccessToken.mockResolvedValue({
      token: "mcp-access-token",
      clientId: "oauth-client",
      scopes: ["mcp:content"],
      expiresAt: 12345,
      rbacSubjectId: "subject-1",
      rbacSubjectAuthenticationJwt: "subject-jwt",
    });
    expect(
      await request({
        authorization: "Bearer mcp-access-token",
        "x-rbac-secret-key": CONFIGURED_SECRET,
      }),
    ).toEqual({
      ok: true,
      token: "mcp-access-token",
      clientId: "oauth-client",
      scopes: ["mcp:content"],
      expiresAt: 12345,
      rbacSubjectId: "subject-1",
      authorization: "Bearer subject-jwt",
    });
    expect(mockVerifyMcpAccessToken).toHaveBeenCalledWith("mcp-access-token");
  });

  it("refuses an invalid bearer even with a matching operator key", async () => {
    mockVerifyMcpAccessToken.mockRejectedValue(new Error("Invalid token"));
    expect(
      await request({
        authorization: "Bearer invalid-token",
        "x-rbac-secret-key": CONFIGURED_SECRET,
      }),
    ).toEqual({ ok: false, message: "Invalid token" });
  });

  it("allows an anonymous connection only in the configured unauthenticated mode", async () => {
    process.env.MCP_SERVICE_AUTH_REQUIRED = "false";
    expect(await request()).toEqual({
      ok: true,
      token: "anonymous",
      clientId: "anonymous",
      scopes: ["mcp:content"],
    });
  });
});
