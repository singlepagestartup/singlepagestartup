/**
 * BDD Suite: wallet login response.
 *
 * Given: the Ethereum login handler mounted on a Hono app, with the service
 *        stubbed to accept a signature and issue a token pair.
 * When: a browser submits a signed message.
 * Then: the token pair comes back in the body and no session cookie is
 *       written.
 */

import { Hono } from "hono";
import { Handler } from ".";
import { Handler as NonceHandler } from "./nonce";
import { api } from "@sps/rbac/models/subject/sdk/server";

function createWalletLoginRoute() {
  const service = {
    authenticationEthereumVirtualMachine: jest.fn().mockResolvedValue({
      jwt: "session-jwt",
      refresh: "refresh-jwt",
    }),
  };
  const handler = new Handler(service as any);
  const hono = new Hono();

  hono.post("/ethereum-virtual-machine", (c, next) => handler.execute(c, next));

  return { hono, service };
}

describe("Given: a browser signs in with a wallet", () => {
  /**
   * BDD Scenario: the pair travels in the body only.
   *
   * Given: a request with a signed message in its form data.
   * When: the handler answers.
   * Then: it returns 201 with the token pair and sets no cookie.
   */
  it("answers with the token pair and writes no session cookie", async () => {
    const { hono, service } = createWalletLoginRoute();
    const signed = {
      message: "1790000000000",
      signature: "0xsignature",
      address: "0xaddress",
    };
    const body = new FormData();

    body.set("data", JSON.stringify(signed));

    const response = await hono.request("/ethereum-virtual-machine", {
      method: "POST",
      headers: { Authorization: "Bearer visitor-access" },
      body,
    });

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({
      data: { jwt: "session-jwt", refresh: "refresh-jwt" },
    });
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(service.authenticationEthereumVirtualMachine).toHaveBeenCalledWith({
      guestToken: "visitor-access",
      data: signed,
    });
  });
});

it("returns the server message through the SDK with the owner's bearer and no cache", async () => {
  const challenge = {
    nonce: "0123456789abcdef0123456789abcdef",
    message: "Sign this exact text\nincluding line breaks.",
    issuedAt: "2026-01-01T10:00:00Z",
    expiresAt: "2026-01-01T10:02:00Z",
  };
  const issue = jest.fn().mockResolvedValue(challenge);
  const nonce = new NonceHandler({
    authenticationEthereumVirtualMachineNonce: issue,
  } as any);
  const app = new Hono();
  app.post(
    "/api/rbac/subjects/authentication/ethereum-virtual-machine/nonce",
    (c, next) => nonce.execute(c, next),
  );
  const transport = jest
    .spyOn(global, "fetch")
    .mockImplementation(async (url, init) => {
      const response = await app.request(String(url), init);
      expect(response.status).toBe(201);
      expect(response.headers.get("cache-control")).toContain("no-store");
      return response;
    });
  const data = {
    address: "0x0000000000000000000000000000000000000001",
    chainId: 10,
    purpose: "link",
  } as const;
  try {
    const result = await api.authenticationEthereumVirtualMachineNonce({
      host: "https://api.example",
      options: { headers: { Authorization: "Bearer owner-access" } },
      data,
    });
    expect(result).toEqual(challenge);
    expect(issue).toHaveBeenCalledWith({ authorization: "owner-access", data });
  } finally {
    transport.mockRestore();
  }
});
