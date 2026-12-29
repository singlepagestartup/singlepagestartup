/**
 * BDD Suite for catalogue access.
 * Given an API with the catalogue route and permission checks
 * When a caller submits a JSON or multipart product
 * Then only the signed-in owner can change the catalogue.
 */
import { Hono } from "hono";
import { randomUUID } from "node:crypto";

const permission = jest.fn();
jest.mock("@sps/providers-kv", () => ({ Provider: jest.fn() }));
jest.mock("@hono/bun", () => ({ upgradeWebSocket: jest.fn() }));
jest.mock("@sps/rbac/models/subject/sdk/server", () => ({
  api: {
    authenticationIsAuthorized: (...args: unknown[]) => permission(...args),
  },
}));
jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  RBAC_JWT_SECRET: "catalogue-route-test",
  RBAC_SECRET_KEY: "catalogue-route-operator",
}));

import { signJwt, verifyJwt } from "@sps/backend-utils";
import { IsAuthorizedMiddleware } from "@sps/middlewares";
import { DefaultApp } from "@sps/shared-backend-api";
import { Controller } from "@sps/rbac/models/subject/backend/app/api/src/lib/controller";
import type { Service } from "@sps/rbac/models/subject/backend/app/api/src/lib/service";
import { Service as CreateProduct } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/startup/ecommerce-module/store/id/product/create";
import { action as productCreate } from "@sps/rbac/models/subject/sdk/server/src/lib/singlepage/ecommerce-module/store/id/product/create";
import { route } from "@sps/rbac/models/subject/sdk/model";

const subjectId = randomUUID();
const mutation = jest.fn().mockResolvedValue({ id: randomUUID() });
const authenticationMe = jest.fn();
const createOffer = jest.fn();
const service = {
  isAuthorizedService: {
    async getSubjectId(token: string) {
      const claims = await verifyJwt(token, "catalogue-route-test", {
        type: "access",
      });
      return (claims.subject as { id?: string } | undefined)?.id;
    },
  },
  authenticationMe,
  ecommerceCatalog: { assertOwner: jest.fn().mockResolvedValue(undefined) },
  ecommerceModuleStoreCreate: { execute: mutation },
  ecommerceModuleStoreFindByIdProductCreate: new CreateProduct({
    storeProducts: { createOffer },
  } as never),
} as unknown as Service;

function catalogueApp() {
  const app = new Hono();
  app.use(new IsAuthorizedMiddleware().init());
  const routes = new DefaultApp(
    {} as never,
    new Controller(service),
    {} as never,
  );
  routes.useRoutes();
  app.route(route, routes.hono);
  return app;
}

async function request(
  props: {
    callerId?: string;
    routeSubjectId?: string;
    target?: string;
    data?: object;
  } = {},
) {
  const app = catalogueApp();
  const callerId = props.callerId ?? randomUUID();
  const token = await signJwt(
    {
      subjectId: callerId,
      type: "access",
      lifetimeInSeconds: 60,
    },
    "catalogue-route-test",
  );
  return app.request(
    `/api/rbac/subjects/${props.routeSubjectId ?? callerId}/ecommerce-module/${props.target ?? "stores"}`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        data: props.data ?? { title: { en: "My store" } },
      }),
    },
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  permission.mockResolvedValue({ ok: true, public: true });
  authenticationMe.mockResolvedValue({ id: subjectId, authenticated: true });
});

test("the normal permission gate rejects before catalogue ownership or mutation runs", async () => {
  permission.mockRejectedValueOnce(
    new Error("Permission error. Route permission missing"),
  );
  expect((await request()).status).toBe(403);
  expect(authenticationMe).not.toHaveBeenCalled();
  expect(mutation).not.toHaveBeenCalled();
});

test("a permitted request must still match the Subject and have a signed-in identity", async () => {
  expect((await request({ routeSubjectId: randomUUID() })).status).toBe(401);
  expect(mutation).not.toHaveBeenCalled();
  authenticationMe.mockResolvedValueOnce({
    id: subjectId,
    authenticated: false,
  });
  expect((await request()).status).toBe(401);
  expect(mutation).not.toHaveBeenCalled();
});

test("a permitted signed-in caller reaches the Subject catalogue service with server-owned scope", async () => {
  expect((await request({ callerId: subjectId })).status).toBe(201);
  expect(permission).toHaveBeenCalledTimes(1);
  expect(mutation).toHaveBeenCalledWith(
    expect.objectContaining({
      subjectId,
      data: expect.objectContaining({
        title: expect.objectContaining({ en: "My store" }),
      }),
    }),
  );
});

test("store creation cannot dispatch another operation or grant ownership", async () => {
  for (const target of [
    "products",
    "subjects-to-ecommerce-module-stores",
    "catalogue-mutations",
  ]) {
    const res = await request({
      callerId: subjectId,
      target,
      data: {
        entity: "subjects-to-ecommerce-module-stores",
        method: "POST",
        data: {
          subjectId,
          ecommerceModuleStoreId: randomUUID(),
          variant: "owner",
        },
      },
    });
    expect(res.status).toBe(404);
  }
  expect(mutation).not.toHaveBeenCalled();
});

test("the SDK sends a JSON product and a multipart product with ordered images to the same authenticated route", async () => {
  const app = catalogueApp();
  const token = await signJwt(
    { subjectId, type: "access", lifetimeInSeconds: 60 },
    "catalogue-route-test",
  );
  const fetch = jest
    .spyOn(globalThis, "fetch")
    .mockImplementation((input, init) =>
      Promise.resolve(app.request(String(input), init)),
    );
  const storeId = randomUUID();
  const data = {
    product: {
      title: { en: "Desk" },
      kind: "physical",
      formula: "unit_price * quantity",
    },
    prices: [{ currencyId: randomUUID(), amount: "10" }],
  };
  const props = {
    id: subjectId,
    host: "http://localhost",
    ecommerceModuleStoreId: storeId,
    data,
    options: {
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
    },
  };
  const result = { product: { id: randomUUID() }, offer: { id: randomUUID() } };
  createOffer.mockResolvedValue(result);
  try {
    await expect(productCreate(props)).resolves.toEqual(result);
    expect(createOffer).toHaveBeenLastCalledWith(
      subjectId,
      expect.objectContaining({
        ...data,
        storeId,
        product: expect.objectContaining(data.product),
      }),
      [],
    );
    const selected = {
      ...data,
      categoryIds: [randomUUID()],
      attributeIds: [randomUUID()],
    };
    const images = [
      new File(["front"], "front.png"),
      new File(["side"], "side.png"),
    ];
    await expect(
      productCreate({ ...props, data: selected, images }),
    ).resolves.toEqual(result);
    const [actor, received, uploaded] = createOffer.mock.lastCall!;
    expect(actor).toBe(subjectId);
    expect(received).toMatchObject(selected);
    expect(uploaded.map((file: File) => file.name)).toEqual([
      "front.png",
      "side.png",
    ]);
    expect(
      await Promise.all(uploaded.map((file: File) => file.text())),
    ).toEqual(["front", "side"]);
  } finally {
    fetch.mockRestore();
  }
});
