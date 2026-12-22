/**
 * BDD Suite: browser and server session transports.
 * Given: a browser on the configured Host or a server SDK.
 * When: a visitor starts, renews or ends a session.
 * Then: only the selected browser cookie carries the refresh credential.
 */
import { Hono } from "hono";
import { signJwt } from "@sps/backend-utils";
import { Handler as Init } from "../init";
import { Handler as Refresh } from "../refresh";
import { Handler as Logout } from "../logout";

jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  NEXT_PUBLIC_HOST_SERVICE_URL: "https://app.example.org",
  API_CORS_ALLOWED_ORIGINS: "",
}));

const id = "a".repeat(24);
const name = "rbac.subject.refresh." + id;
const headers = { Origin: "https://app.example.org", "X-SPS-Session": id };
const url = "https://api.example.org";

async function setup() {
  const refresh = await signJwt(
    { subjectId: "owner", type: "refresh", lifetimeInSeconds: 600 },
    "test-only",
  );
  const pair = { jwt: "access", refresh };
  const service = {
    init: jest.fn().mockResolvedValue({ ...pair, subject: { id: "owner" } }),
    refresh: jest.fn().mockResolvedValue(pair),
    logout: jest.fn().mockResolvedValue({ subject: null }),
  };
  const app = new Hono();
  app.get("/init", (c, next) => new Init(service as any).execute(c, next));
  app.post("/refresh", (c, next) =>
    new Refresh(service as any).execute(c, next),
  );
  app.post("/logout", (c, next) => new Logout(service as any).execute(c, next));
  return { app, service, refresh };
}

describe("Given: browser session renewal", () => {
  it("keeps the signed secret in a host-only expiring cookie and selects it on renewal", async () => {
    const { app, service, refresh } = await setup();
    const res = await app.request(url + "/init", { headers });
    expect(res.status).toBe(201);
    expect(res.headers.get("cache-control")).toBe("no-store");
    await expect(res.json()).resolves.toEqual({ data: { jwt: "access" } });
    const cookie = res.headers.get("set-cookie")!;
    for (const attribute of [
      name + "=" + refresh,
      "HttpOnly",
      "Secure",
      "SameSite=Lax",
      "Path=/api/rbac/subjects/authentication",
      "Expires=",
    ])
      expect(cookie).toContain(attribute);
    expect(cookie).not.toContain("Domain=");
    const renewed = await app.request(url + "/refresh", {
      method: "POST",
      headers: { ...headers, Cookie: cookie.split(";")[0] },
    });
    expect(service.refresh).toHaveBeenCalledWith({ refresh });
    await expect(renewed.json()).resolves.toEqual({ data: { jwt: "access" } });
    expect(renewed.headers.get("set-cookie")).toContain(name + "=");
  });

  it.each([
    { Origin: headers.Origin },
    { ...headers, Origin: "https://untrusted.example.org" },
    { ...headers, Origin: "null" },
    { "X-SPS-Session": id },
  ])(
    "refuses an untrusted browser request before creating a guest (%o)",
    async (requestHeaders) => {
      const { app, service } = await setup();
      const response = await app.request(url + "/init", {
        headers: requestHeaders,
      });
      expect(response.status).toBe(403);
      expect(service.init).not.toHaveBeenCalled();
      expect(response.headers.has("set-cookie")).toBe(false);
    },
  );

  it("accepts a same-origin GET without an Origin header", async () => {
    const { app } = await setup();
    const res = await app.request(url + "/init", {
      headers: { "X-SPS-Session": id, "Sec-Fetch-Site": "same-origin" },
    });
    expect(res.status).toBe(201);
  });

  it("refuses a stale selector even if a body and another cookie are present", async () => {
    const { app, service, refresh } = await setup();
    const body = new FormData();
    body.set("data", JSON.stringify({ refresh }));
    const res = await app.request(url + "/refresh", {
      method: "POST",
      headers: { ...headers, Cookie: name + "x=" + refresh },
      body,
    });
    expect(res.status).toBe(401);
    expect(service.refresh).not.toHaveBeenCalled();
  });

  it("deletes only the selected cookie even when access has expired", async () => {
    const { app } = await setup();
    const res = await app.request(url + "/logout", { method: "POST", headers });
    expect(res.status).toBe(200);
    expect(res.headers.get("set-cookie")).toContain(name + "=;");
    expect(res.headers.get("set-cookie")).toContain("Max-Age=0");
    expect(res.headers.get("set-cookie")).not.toContain("rbac.subject.jwt");
  });
});
