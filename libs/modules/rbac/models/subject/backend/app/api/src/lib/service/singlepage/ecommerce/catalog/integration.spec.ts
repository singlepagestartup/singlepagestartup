import { Service as CreateStore } from "../../../startup/ecommerce/catalog/store/create";
import { Service as UpdateAttribute } from "../../../startup/ecommerce/catalog/attribute/update";
import { Service as DeleteOfferAttribute } from "../../../startup/ecommerce/catalog/offer-attribute/delete";
import { Service as UpdateProduct } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/startup/ecommerce/catalog/product/update";
import { ne } from "drizzle-orm";
import { Service as ProductService } from "@sps/ecommerce/models/product/backend/app/api/src/lib/service";
import { purgeFixture } from "../../../../../../../../../../../../../../tools/testing/purge-fixture";
import { randomUUID } from "node:crypto";
import { Provider as KvProvider } from "@sps/providers-kv";
import { Hono } from "hono";
import { sign } from "hono/jwt";
import {
  DefaultApp,
  createAppAssembly,
  CRUDService,
} from "@sps/shared-backend-api";
import { verifyJwt } from "@sps/backend-utils";
import {
  KV_PROVIDER,
  RBAC_JWT_SECRET,
  RBAC_JWT_TOKEN_LIFETIME_IN_SECONDS,
} from "@sps/shared-utils";
import { getPostgresClient } from "@sps/shared-backend-database-config";
import { Repository as SubjectRepository } from "../../../../repository";
import { Configuration as SubjectConfiguration } from "../../../../configuration";
import { configureSubjectRecordAccess } from "../../../../bootstrap";
import { Service as Reservations } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents/backend/app/api/src/lib/service";
import { Controller } from "../../../../controller";
import type { Service as SubjectService } from "../../../../service";
import { Service } from "../../../startup/ecommerce/catalog";
import type { IConstructorProps } from "./index";

const paths: Record<string, string> = {
  stores: "@sps/ecommerce/models/store",
  products: "@sps/ecommerce/models/product",
  attributes: "@sps/ecommerce/models/attribute",
  "attribute-keys": "@sps/ecommerce/models/attribute-key",
  currencies: "@sps/billing/models/currency",
  "stores-to-products": "@sps/ecommerce/relations/stores-to-products",
  "stores-to-products-to-stores-to-products":
    "@sps/ecommerce/relations/stores-to-products-to-stores-to-products",
  "stores-to-attributes": "@sps/ecommerce/relations/stores-to-attributes",
  "products-to-attributes": "@sps/ecommerce/relations/products-to-attributes",
  "stores-to-products-to-attributes":
    "@sps/ecommerce/relations/stores-to-products-to-attributes",
  "attribute-keys-to-attributes":
    "@sps/ecommerce/relations/attribute-keys-to-attributes",
  "attributes-to-billing-module-currencies":
    "@sps/ecommerce/relations/attributes-to-billing-module-currencies",
  "subjects-to-ecommerce-module-stores":
    "@sps/rbac/relations/subjects-to-ecommerce-module-stores",
  "subjects-to-ecommerce-module-products":
    "@sps/rbac/relations/subjects-to-ecommerce-module-products",
  "profiles-to-ecommerce-module-products":
    "@sps/social/relations/profiles-to-ecommerce-module-products",
  identities: "@sps/rbac/models/identity",
  "subjects-to-identities": "@sps/rbac/relations/subjects-to-identities",
  roles: "@sps/rbac/models/role",
  "subjects-to-roles": "@sps/rbac/relations/subjects-to-roles",
  orders: "@sps/ecommerce/models/order",
  intents: "@sps/billing/models/payment-intent",
  holds: "@sps/ecommerce/relations/orders-to-billing-module-payment-intents",
  acceptedOffers:
    "@sps/ecommerce/relations/orders-to-billing-module-payment-intents-to-stores-to-products",
};
const cleanup: (() => Promise<unknown>)[] = [];
afterEach(async () => {
  jest.restoreAllMocks();
  for (const remove of cleanup.splice(0).reverse()) {
    await remove();
  }
});
afterAll(async () => {
  await getPostgresClient().end();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) kv.client.disconnect();
});

async function fixture(personalOwner: "alice" | "bob" = "alice") {
  const suffix = randomUUID();
  const assembly = createAppAssembly();
  const subject = configureSubjectRecordAccess(assembly);
  const repository = new SubjectRepository(
    new SubjectConfiguration(),
    assembly,
  );
  const people: Record<string, any> = {};
  for (const name of ["alice", "bob", "buyer", "admin"]) {
    const person = await repository.insert({
      slug: `issue414-${name}-${suffix}`,
    });
    people[name] = person;
    cleanup.push(() => purgeFixture(repository, person.id));
  }
  const entities: Record<string, any> = {};
  const repositories: Record<string, any> = {};
  for (const [name, path] of Object.entries(paths)) {
    const { Repository } = await import(
      `${path}/backend/app/api/src/lib/repository`
    );
    const { Configuration } = await import(
      `${path}/backend/app/api/src/lib/configuration`
    );
    const repo = new Repository(new Configuration(), assembly);
    repositories[name] = repo;
    const service = new CRUDService(repo);
    const create = service.create.bind(service);
    service.create = async (props: any) => {
      const record = await create(props);
      cleanup.push(async () => {
        await purgeFixture(repo, String(record.id));
      });
      return record;
    };
    entities[name] = service;
  }
  for (const [name, person] of Object.entries(people)) {
    const identity = await entities.identities.create({
      data: { email: `${name}-${suffix}@example.test` },
    });
    await entities["subjects-to-identities"].create({
      data: { subjectId: person.id, identityId: identity.id },
    });
  }
  const existingAdmin = await entities.roles.find({
    params: {
      filters: { and: [{ column: "slug", method: "eq", value: "admin" }] },
    },
  });
  const role =
    existingAdmin[0] ??
    (await entities.roles.create({
      data: { slug: "admin", title: "Administrator" },
    }));
  await entities["subjects-to-roles"].create({
    data: { subjectId: people.admin.id, roleId: role.id },
  });
  const reservations = new Reservations(
    repositories.holds,
    entities.attributes,
  );
  const service = new Service({
    lockStoreMemberships: (actor, storeId) =>
      subject.module.subjectsToEcommerceModuleStores.lockMemberships(actor, [
        storeId,
      ]),
    lockProductGrant: (id) =>
      subject.module.subjectsToEcommerceModuleProducts.lockRecord(id),
    repository,
    issueRecordPermissions: (paths) =>
      subject.protectedContent.issueRecordPermissions(paths),
    validateWorkTariff: async () => undefined,
    entities: entities as IConstructorProps["entities"],
    stock: reservations,
  });
  const store = await entities.stores.create({
    data: { slug: `issue414-store-${suffix}` },
  });
  await entities["subjects-to-ecommerce-module-stores"].create({
    data: {
      subjectId: people.alice.id,
      ecommerceModuleStoreId: store.id,
      variant: "owner",
    },
  });
  const product = await entities.products.create({
    data: { slug: `issue414-product-${suffix}` },
  });
  await entities["subjects-to-ecommerce-module-products"].create({
    data: {
      subjectId: people[personalOwner].id,
      ecommerceModuleProductId: product.id,
      variant: "owner",
    },
  });
  const currency = await entities.currencies.create({
    data: {
      slug: `issue414-currency-${suffix}`,
      title: "Test currency",
      symbol: "test",
    },
  });
  const app = new Hono();
  const subjectService = {
    ecommerceCatalog: service,
    ecommerceModuleStoreCreate: new CreateStore({
      ecommerceCatalog: service,
    }),
    ecommerceModuleStoreFindByIdAttributeFindByIdUpdate: new UpdateAttribute({
      ecommerceCatalog: service,
    }),
    ecommerceModuleStoreFindByIdOfferFindByIdAttributeLinkFindByIdDelete:
      new DeleteOfferAttribute({
        ecommerceCatalog: service,
      }),
    isAuthorizedService: {
      async getSubjectId(token: string) {
        const claims = await verifyJwt(token, RBAC_JWT_SECRET!, {
          type: "access",
        });
        return (claims.subject as { id: string }).id;
      },
    },
    async authenticationMe({ subjectId }: { subjectId: string }) {
      const identities = await entities["subjects-to-identities"].find({
        params: {
          filters: {
            and: [{ column: "subjectId", method: "eq", value: subjectId }],
          },
        },
      });
      return { id: subjectId, authenticated: identities.length > 0 };
    },
  } as unknown as SubjectService;
  const routes = new DefaultApp(
    {} as never,
    new Controller(subjectService),
    {} as never,
  );
  routes.useRoutes();
  app.route("/api/rbac/subjects", routes.hono);
  const tokens: Record<string, string> = {};
  const now = Math.floor(Date.now() / 1000);
  for (const [name, person] of Object.entries(people)) {
    tokens[name] = await sign(
      {
        subject: { id: person.id },
        iat: now,
        exp: now + RBAC_JWT_TOKEN_LIFETIME_IN_SECONDS,
      },
      RBAC_JWT_SECRET!,
      "HS256",
    );
  }
  const request = (
    url: string,
    actor: string,
    method: string,
    data?: unknown,
  ) =>
    app.request(
      `/api/rbac/subjects/${people[actor].id}/ecommerce-module/${url}`,
      {
        method,
        headers: {
          Authorization: `Bearer ${tokens[actor]}`,
          "Content-Type": "application/json",
        },
        body: method === "DELETE" ? undefined : JSON.stringify({ data }),
      },
    );
  return {
    suffix,
    subject,
    repository,
    entities,
    repositories,
    people,
    service,
    store,
    product,
    currency,
    request,
  };
}

it("rolls back a failed product creation and refuses to attach a different person’s standalone product", async () => {
  const f = await fixture("bob");
  const slug = `issue414-rollback-${f.suffix}`;
  const fail = jest
    .spyOn(f.entities["stores-to-products-to-attributes"], "create")
    .mockRejectedValueOnce(new Error("fixture relation failure"));
  await expect(
    f.service.createOffer({
      subjectId: f.people.alice.id,
      data: {
        storeId: f.store.id,
        product: {
          slug,
          title: { en: "Wardrobe" },
          kind: "physical",
          formula: "unit_price * quantity",
        },
        prices: [{ currencyId: f.currency.id, amount: "5000" }],
      },
    }),
  ).rejects.toThrow("fixture relation failure");
  expect(
    await f.entities.products.find({
      params: {
        filters: { and: [{ column: "slug", method: "eq", value: slug }] },
      },
    }),
  ).toHaveLength(0);
  fail.mockRestore();
  await expect(
    f.service.createOffer({
      subjectId: f.people.alice.id,
      data: {
        storeId: f.store.id,
        productId: f.product.id,
        prices: [{ currencyId: f.currency.id, amount: "5000" }],
        stockQuantity: 3,
      },
    }),
  ).rejects.toThrow("another owner");
  const offers = await f.entities["stores-to-products"].find({
    params: {
      filters: {
        and: [{ column: "productId", method: "eq", value: f.product.id }],
      },
    },
  });
  expect(offers).toEqual([]);
  await expect(
    f.service.assertOwner(f.people.alice.id, "product", f.product.id),
  ).rejects.toThrow("another owner");
  await expect(
    f.service.assertOwner(f.people.bob.id, "product", f.product.id),
  ).resolves.toBeUndefined();
});

it("applies the project's Product selection to the catalog count", async () => {
  const f = await fixture();
  await f.service.createOffer({
    subjectId: f.people.alice.id,
    data: {
      storeId: f.store.id,
      productId: f.product.id,
      prices: [{ currencyId: f.currency.id, amount: "5000" }],
      stockQuantity: 3,
    },
  });
  const counts = () =>
    f.subject.catalogRead.storeProductCounts([f.store.id], []);
  await expect(counts()).resolves.toEqual([{ storeId: f.store.id, count: 1 }]);
  class ProjectProduct extends ProductService {
    override readProjection(alias: string) {
      return this.selectProjection(alias, (fields) =>
        ne(fields.id, f.product.id),
      );
    }
  }
  const product = f.subject.modules.ecommerce.product;
  const replacement = jest
    .spyOn(product, "readProjection")
    .mockImplementation(ProjectProduct.prototype.readProjection.bind(product));
  try {
    await expect(counts()).resolves.toEqual([]);
  } finally {
    replacement.mockRestore();
  }
});

it("authenticates Subject Store creation and assigns only the caller’s owner grant", async () => {
  const f = await fixture();
  const response = await f.request("stores", "alice", "POST", {
    slug: `issue414-raw-store-${f.suffix}`,
  });
  expect(response.status).toBe(201);
  const body = (await response.json()) as { data: { id: string } };
  const grants = await f.entities["subjects-to-ecommerce-module-stores"].find({
    params: {
      filters: {
        and: [
          {
            column: "ecommerceModuleStoreId",
            method: "eq",
            value: body.data.id,
          },
        ],
      },
    },
  });
  expect(grants.map((grant: any) => grant.subjectId)).toEqual([
    f.people.alice.id,
  ]);
});

it("locks real stock rows and rejects cross-owner updates, lowering, deletion and unlinking while held", async () => {
  const f = await fixture();
  const result = await f.service.createOffer({
    subjectId: f.people.alice.id,
    data: {
      productId: f.product.id,
      prices: [{ currencyId: f.currency.id, amount: "5000" }],
      stockQuantity: "3",
    },
  });
  const links = await f.entities["stores-to-products-to-attributes"].find({
    params: {
      filters: {
        and: [
          {
            column: "storesToProductsId",
            method: "eq",
            value: result.offer.id,
          },
        ],
      },
    },
  });
  let stock: any;
  let stockLink: any;
  for (const link of links) {
    const attr = await f.entities.attributes.findById({ id: link.attributeId });
    if (attr.number === "3") {
      stock = attr;
      stockLink = link;
    }
  }
  const order = await f.entities.orders.create({ data: {} });
  const intent = await f.entities.intents.create({ data: { amount: 1 } });
  const hold = await f.entities.holds.create({
    data: {
      orderId: order.id,
      billingModulePaymentIntentId: intent.id,
      reservationQuantity: 2,
      reservationStatus: "held",
    },
  });
  await f.entities.acceptedOffers.create({
    data: { orderPaymentAllocationId: hold.id, offerId: result.offer.id },
  });
  expect(
    (
      await f.request(
        `stores/${f.store.id}/attributes/${stock.id}`,
        "bob",
        "PATCH",
        {
          number: "3",
        },
      )
    ).status,
  ).toBe(403);
  expect(
    (
      await f.request(
        `stores/${f.store.id}/attributes/${stock.id}`,
        "buyer",
        "PATCH",
        { number: "3" },
      )
    ).status,
  ).toBe(403);
  expect(
    (
      await f.request(
        `stores/${f.store.id}/attributes/${stock.id}`,
        "alice",
        "PATCH",
        { number: "1" },
      )
    ).status,
  ).toBe(400);
  expect(
    (
      await f.request(
        `stores/${f.store.id}/offers/${result.offer.id}/attribute-links/${stockLink.id}`,
        "alice",
        "DELETE",
      )
    ).status,
  ).toBe(400);
  expect(
    (
      await f.request(
        `stores/${f.store.id}/attributes/${stock.id}`,
        "admin",
        "PATCH",
        { number: "2" },
      )
    ).status,
  ).toBe(403);
  expect(
    (
      await f.request(
        `stores/${f.store.id}/attributes/${stock.id}`,
        "alice",
        "PATCH",
        { number: "2" },
      )
    ).status,
  ).toBe(200);
  expect((await f.entities.attributes.findById({ id: stock.id })).number).toBe(
    "2",
  );
});

it("preserves the metadata revision check when a product owner submits a stale edit", async () => {
  const f = await fixture();
  await new UpdateProduct({ ecommerceCatalog: f.service }).execute({
    subjectId: f.people.alice.id,
    productId: f.product.id,
    data: {
      metadata: { summary: "Current metadata" },
      _expectedMetadata: {},
    },
  });
  await expect(
    new UpdateProduct({ ecommerceCatalog: f.service }).execute({
      subjectId: f.people.alice.id,
      productId: f.product.id,
      data: { metadata: { summary: "Stale editor" }, _expectedMetadata: {} },
    }),
  ).rejects.toThrow("Metadata changed");
  expect(
    (await f.entities.products.findById({ id: f.product.id })).metadata,
  ).toEqual({ summary: "Current metadata" });
});
