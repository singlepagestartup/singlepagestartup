import { Hono } from "hono";
import { Handler } from "./logout";

function createApp(props: { revokedSubject: { id: string } | null }) {
  const service = {
    logout: jest.fn().mockResolvedValue({ subject: props.revokedSubject }),
  };
  const app = new Hono();

  app.post("/api/rbac/subjects/authentication/logout", (c) => {
    return new Handler(service as any).execute(c, undefined);
  });

  return { app, service };
}

describe("Given: a logout request", () => {
  /**
   * BDD Scenario
   * Given: a request carrying an access token as a bearer, whose subject the
   * service revokes.
   * When: the handler runs.
   * Then: the service receives the token, and the session cookie is deleted.
   */
  it("When: the service revokes the token's subject Then: clears the session cookie", async () => {
    const { app, service } = createApp({
      revokedSubject: { id: "subject-1" },
    });

    const response = await app.request(
      "/api/rbac/subjects/authentication/logout",
      {
        method: "POST",
        headers: { Authorization: "Bearer access-token-1" },
      },
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ data: { ok: true } });
    expect(service.logout).toHaveBeenCalledWith({ token: "access-token-1" });
    expect(response.headers.get("set-cookie")).toContain("rbac.subject.jwt=;");
  });

  /**
   * BDD Scenario
   * Given: a request without a token, so the service revokes nothing.
   * When: the handler runs.
   * Then: the answer is still ok.
   */
  it("When: nothing is revoked Then: answers ok", async () => {
    const { app, service } = createApp({
      revokedSubject: null,
    });

    const response = await app.request(
      "/api/rbac/subjects/authentication/logout",
      { method: "POST" },
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ data: { ok: true } });
    expect(service.logout).toHaveBeenCalledWith({ token: undefined });
  });
});
