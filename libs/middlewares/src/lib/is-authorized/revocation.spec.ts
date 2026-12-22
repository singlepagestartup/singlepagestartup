/**
 * BDD Suite: private resources after session revocation.
 * Given: two devices can read a protected resource.
 * When: Subject revokes access, possibly while an earlier decision is pending.
 * Then: new requests return 401 and reveal no private data.
 */
import { Hono } from "hono";
import { Middleware } from ".";
import { api as rbacModuleSubjectApi } from "@sps/rbac/models/subject/sdk/server";

jest.mock("@sps/rbac/models/subject/sdk/server", () => ({
  api: { authenticationIsAuthorized: jest.fn() },
}));

const authorize = jest.mocked(rbacModuleSubjectApi.authenticationIsAuthorized);

function createApp() {
  const app = new Hono();
  app.use(new Middleware().init());
  app.get("/api/ecommerce/orders", (c) => c.json({ data: [] }));
  app.get("/api/ecommerce/orders/receipt", (c) => c.json({ data: [] }));
  return app;
}

beforeEach(() => authorize.mockReset());

it.each(["/api/ecommerce/orders", "/api/ecommerce/orders/receipt"])(
  "refuses both devices at %s after the Subject service revokes their sessions",
  async (route) => {
    const app = createApp();
    const read = (token: string) =>
      app.request(route, {
        headers: { Authorization: `Bearer ${token}` },
      });
    authorize.mockResolvedValue({ ok: true, public: false });
    expect((await read("phone-token")).status).toBe(200);
    expect((await read("phone-token")).status).toBe(200);
    expect((await read("laptop-token")).status).toBe(200);

    authorize.mockRejectedValue(
      new Error("Authentication error. Token revoked"),
    );
    expect((await read("phone-token")).status).toBe(401);
    expect((await read("laptop-token")).status).toBe(401);
  },
);

it("does not grant a new read using a decision pending at logout", async () => {
  const app = new Hono();
  app.use(new Middleware().init());
  const path =
    "/api/rbac/subjects/9d213e05-1c95-47ff-ada1-92e482768da5/identities";
  const email = "owner@example.test";
  app.get(path, (c) => c.json({ data: [{ email }] }));
  const read = () =>
    app.request(path, { headers: { Authorization: "Bearer phone-token" } });
  let started!: () => void;
  const reading = new Promise<void>((resolve) => {
    started = resolve;
  });
  let release!: () => void;
  const delay = new Promise<void>((resolve) => {
    release = resolve;
  });
  authorize.mockResolvedValue({ ok: true, public: false });
  const before = await read();
  expect(before.status).toBe(200);
  expect(await before.text()).toContain(email);
  authorize.mockImplementationOnce(async () => {
    started();
    await delay;
    return { ok: true, public: false };
  });
  const earlier = read();
  await reading;
  authorize.mockRejectedValue(new Error("Authentication error. Token revoked"));
  const afterLogout = read();
  release();
  const [, concurrent] = await Promise.all([earlier, afterLogout]);
  for (const response of [concurrent, await read()]) {
    expect(response.status).toBe(401);
    expect(await response.text()).not.toContain(email);
  }
});
