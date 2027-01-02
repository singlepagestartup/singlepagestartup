import { randomUUID } from "node:crypto";
import { Hono } from "hono";
import { signJwt } from "@sps/backend-utils";
import { IsAuthorizedMiddleware } from "@sps/middlewares";
import {
  bootstrap,
  createService,
} from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";
import { route } from "@sps/rbac/models/subject/sdk/model";
import { ExceptionFilter } from "@sps/shared-backend-api";
import { RBAC_JWT_SECRET } from "@sps/shared-utils";
import { createScenarioAssembly } from "./assembly";

/** Keep the real authorization request and the Subject controller in the fixture's transaction. */
export async function walletSessions() {
  const assembly = createScenarioAssembly();
  const subject = createService(assembly);
  const { app } = await bootstrap(assembly);
  const authorization = new Hono().route(route, app.hono);
  const api = new Hono();
  const errors = new ExceptionFilter();
  api.onError((error, context) => errors.catch(error, context));
  api.use(
    new IsAuthorizedMiddleware({
      dispatchAuthorizationRequest: async (url, init) =>
        authorization.request(url.pathname + url.search, init),
    }).init(),
  );
  api.route(route, app.hono);

  async function session(slug: string | null = "user") {
    const { id } = await subject.create({ data: {} });
    const { identity, subjectsToIdentities, role, subjectsToRoles } =
      subject.module;
    const login = await identity.create({
      data: { email: randomUUID() + "@example.test" },
    });
    await subjectsToIdentities.create({
      data: { subjectId: id, identityId: login.id },
    });
    if (slug) {
      const [access] = await role.find({
        params: {
          filters: { and: [{ column: "slug", method: "eq", value: slug }] },
        },
      });
      if (!access)
        throw new Error(
          `Seed the ${slug} role before exercising wallet routes`,
        );
      await subjectsToRoles.create({
        data: { subjectId: id, roleId: access.id },
      });
    }
    const token = await signJwt(
      { subjectId: id, type: "access", lifetimeInSeconds: 600 },
      RBAC_JWT_SECRET!,
    );
    const path = route + "/" + id;
    const request = (url: string, method = "GET", body?: unknown) =>
      api.request(url, {
        method,
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    async function read<T>(
      url: string,
      method = "GET",
      body?: unknown,
    ): Promise<T> {
      const response = await request(url, method, body);
      if (!response.ok)
        throw new Error(
          `${method} ${url} returned ${response.status} · ${await response.text()}`,
        );
      return ((await response.json()) as { data: T }).data;
    }
    const store = (storeId: string) =>
      path + "/ecommerce-module/stores/" + storeId + "/billing-module";
    return {
      id,
      authorization: "Bearer " + token,
      path,
      request,
      read,
      store,
      wallets: path + "/billing-module/wallets",
    };
  }
  return { api, subject, session };
}

jest.mock("@hono/bun", () => ({ upgradeWebSocket: jest.fn() }));
