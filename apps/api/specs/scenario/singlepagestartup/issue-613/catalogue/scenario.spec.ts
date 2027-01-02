/**
 * BDD Suite: a seller manages the catalogue through independent Subject actions.
 * Given an owner of two stores and a product in the first
 * When they change an offer, use another store, attempt deletion or lose their membership
 * Then each operation checks both its grant and the current resource relationships.
 */
import { randomUUID } from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { CallToolResultSchema } from "@modelcontextprotocol/sdk/types.js";
import { createMcpServer } from "../../../../../../mcp/actions";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "@sps/shared-frontend-client-api";
import { globalActionsStore } from "@sps/shared-frontend-client-store";
import {
  clientHost as rbacModuleSubjectClientHost,
  serverHost as rbacModuleSubjectServerHost,
} from "@sps/rbac/models/subject/sdk/model";
import { api as rbacModuleSubjectClientApi } from "@sps/rbac/models/subject/sdk/client";
import { Provider as KvProvider } from "@sps/providers-kv";
import { KV_PROVIDER } from "@sps/shared-utils";
import { withConsistencyTransaction } from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { api as rbacModuleSubjectServerApi } from "@sps/rbac/models/subject/sdk/server";
import { Handler as DeleteOffer } from "@sps/rbac/models/subject/backend/app/api/src/lib/controller/startup/ecommerce-module/catalog/offer/delete";
import { Service as SetOfferAttribute } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/startup/ecommerce/catalog/offer-attribute/set";
import { walletSessions } from "../../../test-utils/wallet-session";

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) kv.client.disconnect();
});

async function setup() {
  const { api, session, subject } = await walletSessions();
  const seller = await session(null);
  const prefix = seller.path + "/ecommerce-module";
  const stores = prefix + "/stores";
  const createStore = () =>
    seller.read<{ id: string }>(stores, "POST", {
      data: { slug: randomUUID() },
    });
  const store = await createStore(),
    second = await createStore();
  const { ecommerce } = subject.modules;
  const members = subject.module.subjectsToEcommerceModuleStores;
  const [membership] = await members.find({
    params: {
      filters: {
        and: [
          { column: "subjectId", method: "eq", value: seller.id },
          { column: "ecommerceModuleStoreId", method: "eq", value: store.id },
          { column: "variant", method: "eq", value: "owner" },
        ],
      },
    },
  });
  expect(membership?.subjectId).toBe(seller.id);
  const product = await ecommerce.product.create({
    data: { slug: randomUUID() },
  });
  const offer = await ecommerce.storesToProducts.create({
    data: { storeId: store.id, productId: product.id, sku: randomUUID() },
  });
  const storePath = stores + "/" + store.id;
  const path = storePath + "/offers/" + offer.id;
  const wrong = stores + "/" + second.id + "/offers/" + offer.id;
  const host = "http://catalogue.test";
  const fetch = globalThis.fetch;
  jest.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = new URL(
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.href
          : input.url,
    );
    if (
      url.origin === rbacModuleSubjectServerHost &&
      new Headers(init?.headers).has("authorization")
    )
      return api.request(url.pathname + url.search, init);
    if (url.origin !== host && url.origin !== rbacModuleSubjectClientHost)
      return fetch(input, init);
    return seller.request(
      url.pathname,
      init?.method,
      init?.body ? JSON.parse(String(init.body)) : undefined,
    );
  });
  const scope = { id: seller.id, host, ecommerceModuleStoreId: store.id };
  const offerScope = { ...scope, ecommerceModuleOfferId: offer.id };
  const value = { key: "weight", field: "number", number: "15" } as const;
  return {
    subject,
    session,
    seller,
    members,
    membership,
    ecommerce,
    product,
    offer,
    scope,
    offerScope,
    value,
    storePath,
    path,
    wrong,
    prefix,
  };
}

function scenario(
  name: string,
  run: (f: Awaited<ReturnType<typeof setup>>) => Promise<void>,
) {
  it(
    name,
    async () => {
      const rollback = new Error("Discard catalogue fixture");
      try {
        await withConsistencyTransaction(getDrizzle({}), async () => {
          await run(await setup());
          throw rollback;
        });
      } catch (error) {
        if (error !== rollback) throw error;
      } finally {
        jest.restoreAllMocks();
      }
    },
    60000,
  );
}

scenario(
  "allows PATCH but refuses DELETE before its handler and refuses a different parent",
  async ({
    subject,
    session,
    seller,
    ecommerce,
    product,
    offer,
    offerScope,
    path,
    wrong,
    prefix,
  }) => {
    const { role, subjectsToRoles } = subject.module;
    const { permission, rolesToPermissions } = role.module;
    const other = await session(null);
    for (const [method, subjectId] of [
      ["PATCH", seller.id],
      ["DELETE", other.id],
    ] as const) {
      const grant = await role.create({
        data: { slug: randomUUID(), title: method },
      });
      const { permission: match } = await permission.resolveByRoute({
        permission: { type: "HTTP", route: path, method },
      });
      await rolesToPermissions.create({
        data: { roleId: grant.id, permissionId: match!.id },
      });
      await subjectsToRoles.create({ data: { roleId: grant.id, subjectId } });
    }
    const sku = randomUUID();
    const saved =
      await rbacModuleSubjectServerApi.ecommerceModuleStoreFindByIdOfferFindByIdUpdate(
        { ...offerScope, data: { sku } },
      );
    const actualSku: string = saved.sku;
    expect(actualSku).toBe(sku);
    const removal = jest.spyOn(DeleteOffer.prototype, "execute");
    expect((await seller.request(path, "DELETE")).status).toBe(403);
    expect(removal).not.toHaveBeenCalled();
    expect(
      (await seller.request(wrong, "PATCH", { data: { sku: "another" } }))
        .status,
    ).toBe(403);
    for (const body of [
      { method: "DELETE", data: { sku: "changed" } },
      { data: { entity: "stores", sku: "changed" } },
      { data: { storeId: offer.storeId, deletedAt: new Date() } },
    ]) {
      expect((await seller.request(path, "PATCH", body)).status).toBe(422);
    }
    for (const old of ["catalogue-mutations", "catalogue-attributes"]) {
      const response = await seller.request(prefix + "/" + old, "POST", {
        data: {
          entity: "stores-to-products",
          method: "DELETE",
          recordId: offer.id,
        },
      });
      expect([403, 404]).toContain(response.status);
    }
    expect(
      await ecommerce.storesToProducts.findById({ id: offer.id }),
    ).toMatchObject({ sku, storeId: offer.storeId, productId: product.id });
  },
);

scenario(
  "requires both the offer attribute permission and current store ownership through MCP",
  async ({ seller, session, subject, path, value, ecommerce, offerScope }) => {
    const { role, subjectsToRoles } = subject.module;
    const { permission, rolesToPermissions } = role.module;
    const other = await session(null);
    const route = path + "/attributes";
    const original = await seller.read<{ id: string }>(route, "POST", {
      data: value,
    });
    const editors = await role.create({
      data: { slug: randomUUID(), title: "Offer editors" },
    });
    const { permission: write } = await permission.resolveByRoute({
      permission: { type: "HTTP", method: "POST", route },
    });
    await rolesToPermissions.create({
      data: { roleId: editors.id, permissionId: write!.id },
    });
    const grant = (subjectId: string) =>
      subjectsToRoles.create({ data: { roleId: editors.id, subjectId } });
    await grant(other.id);
    const change = { data: { ...value, number: "25" } };
    const server = createMcpServer();
    const client = new Client({ name: "offer-editor", version: "1" });
    const [reader, writer] = InMemoryTransport.createLinkedPair();
    const setAttribute = async (authorization: string) => {
      const result = await client.callTool({
        name: "sdk-call",
        arguments: {
          method:
            "rbac.subject.ecommerceModuleStoreFindByIdOfferFindByIdAttributeSet",
          props: {
            ecommerceModuleStoreId: offerScope.ecommerceModuleStoreId,
            ecommerceModuleOfferId: offerScope.ecommerceModuleOfferId,
            ...change,
          },
          dryRun: false,
        },
        _meta: { authorization },
      });
      const [part] = CallToolResultSchema.parse(result).content;
      if (part.type !== "text")
        throw new Error("Missing offer attribute response");
      return JSON.parse(part.text);
    };
    try {
      await server.connect(writer);
      await client.connect(reader);
      for (const { authorization } of [seller, other])
        expect(await setAttribute(authorization)).toMatchObject({
          ok: false,
          error: {
            message: expect.stringMatching(/forbidden|permission|403/i),
          },
        });
      expect(
        await ecommerce.attribute.findById({ id: original.id }),
      ).toMatchObject({
        number: value.number,
      });

      await grant(seller.id);
      expect(await setAttribute(seller.authorization)).toMatchObject({
        ok: true,
        data: { id: original.id, number: "25" },
      });
    } finally {
      await client.close();
      await server.close();
    }
  },
);

scenario(
  "commits valid JSON dates, clears one and preserves the other on invalid input",
  async ({ seller, scope, offerScope, value, storePath, wrong, ecommerce }) => {
    const attribute =
      await rbacModuleSubjectServerApi.ecommerceModuleStoreFindByIdOfferFindByIdAttributeSet(
        { ...offerScope, data: value },
      );
    const path = storePath + "/attributes/" + attribute.id;
    const date = new Date("2026-03-26T00:00:00.000Z");
    const datetime = new Date("2026-05-21T11:15:00.000Z");
    const update =
      rbacModuleSubjectServerApi.ecommerceModuleStoreFindByIdAttributeFindByIdUpdate;
    const input = { ...scope, ecommerceModuleAttributeId: attribute.id };
    const saved = await update({ ...input, data: { date, datetime } });
    expect(saved).toMatchObject({
      date: date.toISOString(),
      datetime: datetime.toISOString(),
    });
    await update({ ...input, data: { date: null } });
    expect(
      (
        await seller.request(path, "PATCH", {
          data: { date: "2026-02-31", datetime: null },
        })
      ).status,
    ).toBe(422);
    expect(
      (await seller.request(wrong + "/attributes", "POST", { data: value }))
        .status,
    ).toBe(403);
    expect(
      (
        await seller.request(storePath + "/attributes", "POST", {
          data: {
            ...value,
            owner: { type: "offer", id: offerScope.ecommerceModuleOfferId },
          },
        })
      ).status,
    ).toBe(422);
    expect(
      await ecommerce.attribute.findById({ id: attribute.id }),
    ).toMatchObject({ date: null, datetime });
  },
);

scenario(
  "refuses a revoked membership when the seller reaches the write lock",
  async ({ subject, seller, members, membership, ecommerce, offer, path }) => {
    const { repository } = subject.ecommerceCatalog.dependencies;
    const lock = repository.withCatalogLock.bind(repository);
    jest
      .spyOn(repository, "withCatalogLock")
      .mockImplementationOnce(async (...args) => {
        await members.delete({ id: membership.id });
        return lock(...args);
      });
    expect(
      (await seller.request(path, "PATCH", { data: { sku: randomUUID() } }))
        .status,
    ).toBe(403);
    expect(await members.findById({ id: membership.id })).toBeFalsy();
    expect(
      await ecommerce.storesToProducts.findById({ id: offer.id }),
    ).toMatchObject({ sku: offer.sku });
  },
);

scenario(
  "keeps the first owner and public read atomic with store creation",
  async ({ seller, prefix, subject, members, ecommerce }) => {
    const slug = randomUUID();
    const before = await subject.module.role.module.permission.count();
    jest
      .spyOn(members, "create")
      .mockRejectedValueOnce(
        new Error("Conflict error. Owner could not be saved"),
      );
    const response = await seller.request(prefix + "/stores", "POST", {
      data: { slug },
    });
    expect(response.status).toBe(409);
    expect(
      await ecommerce.store.find({
        params: {
          filters: { and: [{ column: "slug", method: "eq", value: slug }] },
        },
      }),
    ).toEqual([]);
    expect(await subject.module.role.module.permission.count()).toEqual(before);
  },
);

scenario(
  "inherits store and product writes when Startup restricts only offer attributes",
  async ({ subject, seller, scope, product, path, value, ecommerce }) => {
    class Restricted extends SetOfferAttribute {
      override async execute(
        input: Parameters<SetOfferAttribute["execute"]>[0],
      ) {
        if (input.subjectId === seller.id)
          throw new Error("Permission error. Price manager required");
        return super.execute(input);
      }
    }
    jest
      .spyOn(
        subject,
        "ecommerceModuleStoreFindByIdOfferFindByIdAttributeSet",
        "get",
      )
      .mockReturnValue(new Restricted(subject));
    expect(
      (await seller.request(path + "/attributes", "POST", { data: value }))
        .status,
    ).toBe(403);
    const storeValue =
      await rbacModuleSubjectServerApi.ecommerceModuleStoreFindByIdAttributeSet(
        {
          ...scope,
          data: value,
        },
      );
    const productValue =
      await rbacModuleSubjectServerApi.ecommerceModuleProductFindByIdAttributeSet(
        {
          id: seller.id,
          host: scope.host,
          ecommerceModuleProductId: product.id,
          data: value,
        },
      );
    expect(productValue.id).not.toBe(storeValue.id);
    for (const id of [storeValue.id, productValue.id])
      expect(await ecommerce.attribute.findById({ id })).toMatchObject({
        id,
        number: "15",
      });
  },
);

// Given a cached offer value, saving a replacement should update existing readers
// and publish the action under its actual store and offer, without a duplicate row.
scenario(
  "updates cached attributes and invalidates the seller context after a client write",
  async ({ seller, offer, offerScope, value, path, prefix }) => {
    const attribute =
      await rbacModuleSubjectServerApi.ecommerceModuleStoreFindByIdOfferFindByIdAttributeSet(
        {
          ...offerScope,
          data: value,
        },
      );
    const list = ["/api/ecommerce/attributes"];
    const detail = [list[0] + "/" + attribute.id];
    const context = [prefix + "/catalogue-context"];
    const original = Object.getOwnPropertyDescriptor(globalThis, "document");
    const previous = globalActionsStore.getState().stores;
    try {
      Object.defineProperty(globalThis, "document", {
        configurable: true,
        value: { cookie: "" },
      });
      queryClient.setQueryData(list, [attribute]);
      queryClient.setQueryData(detail, attribute);
      queryClient.setQueryData(context, { offers: [offer] });
      const saved = jest.fn();
      let save!: () => Promise<unknown>;
      function Editor() {
        const mutation =
          rbacModuleSubjectClientApi.ecommerceModuleStoreFindByIdOfferFindByIdAttributeSet(
            {
              reactQueryOptions: { onSuccess: saved },
            },
          );
        save = () =>
          mutation.mutateAsync({
            id: seller.id,
            ecommerceModuleStoreId: offer.storeId,
            ecommerceModuleOfferId: offer.id,
            data: { ...value, number: "21" },
          });
        return null;
      }
      renderToString(
        createElement(
          QueryClientProvider,
          { client: queryClient },
          createElement(Editor),
        ),
      );
      const result = await save();
      expect(result).toMatchObject({ id: attribute.id, number: "21" });
      expect(queryClient.getQueryData(list)).toEqual([result]);
      expect(queryClient.getQueryData(detail)).toEqual(result);
      expect(queryClient.getQueryState(context)?.isInvalidated).toBe(true);
      expect(
        globalActionsStore
          .getState()
          .getActionsFromStoreByName(path + "/attributes"),
      ).toMatchObject([{ type: "mutation", result }]);
      expect(saved).toHaveBeenCalledTimes(1);
    } finally {
      queryClient.clear();
      globalActionsStore.setState({ stores: previous });
      if (original) Object.defineProperty(globalThis, "document", original);
      else Reflect.deleteProperty(globalThis, "document");
    }
  },
);
