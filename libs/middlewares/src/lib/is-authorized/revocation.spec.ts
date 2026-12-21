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
  "rechecks %s on every request after the Subject service rejects expired or revoked sessions",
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
    expect(authorize).toHaveBeenCalledTimes(3);

    authorize.mockRejectedValue(
      new Error("Authentication error. Token revoked"),
    );
    expect((await read("phone-token")).status).toBe(401);
    expect((await read("laptop-token")).status).toBe(401);
    expect(authorize).toHaveBeenCalledTimes(5);
  },
);
