/**
 * BDD Suite: MCP outbound credential forwarding
 *
 * Given the MCP process patches fetch to forward the caller's credentials
 * When code calls the SinglePageStartup API or any other origin, with or without a request context
 * Then only requests to the API origin receive the request credentials or the local operator secret
 */
import { API_SERVICE_URL } from "@sps/shared-utils";
import {
  installMcpFetchAuthForwarding,
  runWithMcpRequestAuthContext,
} from "./auth-context";

describe("MCP outbound credential forwarding", () => {
  const originalFetch = globalThis.fetch;
  const originalOperatorSecret = process.env["RBAC_SECRET_KEY"];
  const sent: Array<{
    url: string;
    headers: Headers;
    redirect?: RequestRedirect;
  }> = [];
  const apiUrl = `${API_SERVICE_URL}/api/blog/articles`;
  const otherUrl = "https://files.example.com/cover.webp";
  const preconnect = jest.fn<void, [url: string | URL]>();

  beforeAll(() => {
    globalThis.fetch = Object.assign(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const request = input instanceof Request ? input : undefined;
        sent.push({
          url: request?.url ?? String(input),
          headers: new Headers(init?.headers ?? request?.headers),
          redirect: init?.redirect ?? request?.redirect,
        });

        return new Response("{}");
      },
      { preconnect },
    );
    installMcpFetchAuthForwarding();
  });

  afterAll(() => {
    globalThis.fetch = originalFetch;
    if (originalOperatorSecret === undefined) {
      delete process.env["RBAC_SECRET_KEY"];
    } else {
      process.env["RBAC_SECRET_KEY"] = originalOperatorSecret;
    }
  });

  beforeEach(() => {
    sent.length = 0;
    process.env["RBAC_SECRET_KEY"] = "local-operator-secret";
  });

  it("preserves the runtime fetch preconnect method", () => {
    expect(fetch.preconnect).toBe(preconnect);
    fetch.preconnect(otherUrl);

    expect(preconnect).toHaveBeenCalledWith(otherUrl);
    expect(sent).toHaveLength(0);
  });

  /**
   * BDD Scenario: Request credentials reach the API
   *
   * Given an MCP request authenticated with a subject JWT
   * When a tool calls the API
   * Then the API request carries that Authorization header
   */
  it("forwards the request context credentials to the API", async () => {
    await runWithMcpRequestAuthContext(
      { authorization: "Bearer subject-jwt" },
      () => fetch(apiUrl),
    );

    expect(sent[0].headers.get("authorization")).toBe("Bearer subject-jwt");
    expect(sent[0].redirect).toBe("error");
  });

  /**
   * BDD Scenario: The local operator secret reaches the API
   *
   * Given no MCP request context, as in a stdio process
   * When code calls the API
   * Then the API request carries the operator secret from the environment
   */
  it("uses only the verified sender's credentials on bearer-authenticated API calls", async () => {
    await runWithMcpRequestAuthContext({ authorization: "Bearer sender" }, () =>
      fetch(
        new Request(apiUrl, {
          headers: {
            Authorization: "Bearer unrelated",
            "X-RBAC-SECRET-KEY": "operator-fixture",
            Cookie: "rbac.subject.jwt=another-account",
            "Content-Type": "application/json",
          },
        }),
      ),
    );
    expect(sent[0].headers.get("authorization")).toBe("Bearer sender");
    expect(sent[0].headers.has("x-rbac-secret-key")).toBe(false);
    expect(sent[0].headers.has("cookie")).toBe(false);
    expect(sent[0].headers.get("content-type")).toBe("application/json");
  });

  it("sends the local operator secret to the API without a request context", async () => {
    await fetch(apiUrl);

    expect(sent[0].headers.get("x-rbac-secret-key")).toBe(
      "local-operator-secret",
    );
  });

  it("refuses caller-enabled redirects for Request objects with explicit credentials", async () => {
    await fetch(
      new Request(apiUrl, {
        headers: { Authorization: "Bearer explicit-jwt" },
        redirect: "follow",
      }),
      { redirect: "follow" },
    );
    expect(sent[0].redirect).toBe("error");
    expect(sent[0].headers.get("authorization")).toBe("Bearer explicit-jwt");
    expect(sent[0].headers.has("x-rbac-secret-key")).toBe(false);
  });

  it("does not add operator credentials to login and refresh requests", async () => {
    await runWithMcpRequestAuthContext({}, () =>
      fetch(apiUrl, { method: "POST", body: "credentials" }),
    );
    expect(sent[0].headers.has("x-rbac-secret-key")).toBe(false);
    expect(sent[0].headers.has("authorization")).toBe(false);
    expect(sent[0].redirect).toBe("error");
  });

  /**
   * BDD Scenario: Other origins receive no credentials
   *
   * Given a request context with a JWT and a secret, and a call without any context
   * When code fetches a URL on another origin
   * Then neither request carries Authorization or X-RBAC-SECRET-KEY
   */
  it("sends no credentials to another origin", async () => {
    await runWithMcpRequestAuthContext(
      { authorization: "Bearer subject-jwt", rbacSecretKey: "request-secret" },
      () => fetch(otherUrl),
    );
    await fetch(otherUrl);

    expect(sent).toHaveLength(2);

    for (const request of sent) {
      expect(request.url).toBe(otherUrl);
      expect(request.headers.has("authorization")).toBe(false);
      expect(request.headers.has("x-rbac-secret-key")).toBe(false);
    }
  });
});
