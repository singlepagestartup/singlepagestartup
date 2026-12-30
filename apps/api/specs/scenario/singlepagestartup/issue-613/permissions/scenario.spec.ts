/**
 * BDD Suite: independent catalogue grants.
 * Given an authenticated seller excluded from the permission for a write
 * When a consumer submits it through either Subject SDK
 * Then the installed permission matches its method and path and the server denies the request.
 * Given a project with an existing narrower grant
 * When its operator imports the split permissions twice and recovers the original data
 * Then only the intended roles have access at each step.
 */
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "@sps/shared-frontend-client-api";
import { Provider as KvProvider } from "@sps/providers-kv";
import { KV_PROVIDER } from "@sps/shared-utils";
import { withConsistencyTransaction } from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { api as rbacModuleSubjectServerApi } from "@sps/rbac/models/subject/sdk/server";
import { api as rbacModuleSubjectClientApi } from "@sps/rbac/models/subject/sdk/client";
import {
  clientHost as rbacModuleSubjectClientHost,
  serverHost as rbacModuleSubjectServerHost,
} from "@sps/rbac/models/subject/sdk/model";
import { walletSessions } from "../../../test-utils/wallet-session";

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) kv.client.disconnect();
});

const storeId = randomUUID(),
  productId = randomUUID(),
  offerId = randomUUID(),
  attributeId = randomUUID(),
  linkId = randomUUID();
const store = { ecommerceModuleStoreId: storeId };
const product = { ecommerceModuleProductId: productId };
const offer = { ...store, ecommerceModuleOfferId: offerId };
const attribute = { ...store, ecommerceModuleAttributeId: attributeId };
const value = { key: "weight", field: "number", number: "1" } as const;

function action<T extends { id: string }>(
  method: string,
  suffix: string,
  permissionId: string,
  server: (props: T) => Promise<unknown>,
  useAction: () => { mutateAsync: (props: NoInfer<T>) => Promise<unknown> },
  input: Omit<NoInfer<T>, "id">,
) {
  return {
    method,
    suffix,
    permissionId,
    async request(id: string) {
      const props = { id, ...input } as T;
      let submit: () => Promise<unknown>;
      function Consumer() {
        const mutation = useAction();
        submit = () => mutation.mutateAsync(props);
        return null;
      }
      renderToString(
        createElement(
          QueryClientProvider,
          { client: queryClient },
          createElement(Consumer),
        ),
      );
      await expect(server(props)).rejects.toBeDefined();
      await expect(submit!()).rejects.toBeDefined();
    },
  };
}

const writes = [
  action(
    "POST",
    `/stores`,
    "d0b45539-f5a6-4616-bae0-3b97450e39dc",
    rbacModuleSubjectServerApi.ecommerceModuleStoreCreate,
    rbacModuleSubjectClientApi.ecommerceModuleStoreCreate,
    { data: { slug: randomUUID() } },
  ),
  action(
    "PATCH",
    `/stores/${storeId}`,
    "6c6719d8-abc4-495f-94ae-563b87b70c47",
    rbacModuleSubjectServerApi.ecommerceModuleStoreFindByIdUpdate,
    rbacModuleSubjectClientApi.ecommerceModuleStoreFindByIdUpdate,
    { ...store, data: { adminTitle: "Edited" } },
  ),
  action(
    "DELETE",
    `/stores/${storeId}`,
    "e4166b1a-eda3-4176-8c1a-e30772a9d0fc",
    rbacModuleSubjectServerApi.ecommerceModuleStoreFindByIdDelete,
    rbacModuleSubjectClientApi.ecommerceModuleStoreFindByIdDelete,
    { ...store },
  ),
  action(
    "PATCH",
    `/products/${productId}`,
    "093e6cd8-a729-4d39-ac67-0435e04d22bb",
    rbacModuleSubjectServerApi.ecommerceModuleCatalogProductUpdate,
    rbacModuleSubjectClientApi.ecommerceModuleCatalogProductUpdate,
    { productId, data: { adminTitle: "Edited" } },
  ),
  action(
    "DELETE",
    `/products/${productId}`,
    "de8c4e9f-76a7-465f-85da-e2d790f26aa4",
    rbacModuleSubjectServerApi.ecommerceModuleCatalogProductDelete,
    rbacModuleSubjectClientApi.ecommerceModuleCatalogProductDelete,
    { productId },
  ),
  action(
    "POST",
    `/stores/${storeId}/offers`,
    "b2c46e27-9805-4665-aca5-50bbd45821d6",
    rbacModuleSubjectServerApi.ecommerceModuleStoreFindByIdOfferCreate,
    rbacModuleSubjectClientApi.ecommerceModuleStoreFindByIdOfferCreate,
    { ...store, data: { productId, sku: randomUUID() } },
  ),
  action(
    "PATCH",
    `/stores/${storeId}/offers/${offerId}`,
    "24ca2989-dd91-4b2b-90b4-e37140c6f914",
    rbacModuleSubjectServerApi.ecommerceModuleStoreFindByIdOfferFindByIdUpdate,
    rbacModuleSubjectClientApi.ecommerceModuleStoreFindByIdOfferFindByIdUpdate,
    { ...offer, data: { sku: randomUUID() } },
  ),
  action(
    "DELETE",
    `/stores/${storeId}/offers/${offerId}`,
    "ca0abf0b-6adb-4f77-8d53-ca52060898ff",
    rbacModuleSubjectServerApi.ecommerceModuleStoreFindByIdOfferFindByIdDelete,
    rbacModuleSubjectClientApi.ecommerceModuleStoreFindByIdOfferFindByIdDelete,
    { ...offer },
  ),
  action(
    "POST",
    `/stores/${storeId}/offers/${offerId}/links`,
    "e579686c-93cb-43f2-97f7-bc0bbe9a2a5f",
    rbacModuleSubjectServerApi.ecommerceModuleStoreFindByIdOfferFindByIdLinkCreate,
    rbacModuleSubjectClientApi.ecommerceModuleStoreFindByIdOfferFindByIdLinkCreate,
    {
      ...offer,
      data: { targetStoresToProductsId: randomUUID(), variant: "delivery" },
    },
  ),
  action(
    "PATCH",
    `/stores/${storeId}/offers/${offerId}/links/${linkId}`,
    "77b137ab-adbb-4a36-8518-0545e7342af8",
    rbacModuleSubjectServerApi.ecommerceModuleStoreFindByIdOfferFindByIdLinkFindByIdUpdate,
    rbacModuleSubjectClientApi.ecommerceModuleStoreFindByIdOfferFindByIdLinkFindByIdUpdate,
    { ...offer, linkId, data: { orderIndex: 2 } },
  ),
  action(
    "DELETE",
    `/stores/${storeId}/offers/${offerId}/links/${linkId}`,
    "13a85b9a-0d07-4d4f-8aac-11d74b38ffcc",
    rbacModuleSubjectServerApi.ecommerceModuleStoreFindByIdOfferFindByIdLinkFindByIdDelete,
    rbacModuleSubjectClientApi.ecommerceModuleStoreFindByIdOfferFindByIdLinkFindByIdDelete,
    { ...offer, linkId },
  ),
  action(
    "PATCH",
    `/stores/${storeId}/attributes/${attributeId}`,
    "aad4e36a-2c85-4acc-8b11-b9344128813f",
    rbacModuleSubjectServerApi.ecommerceModuleStoreFindByIdAttributeFindByIdUpdate,
    rbacModuleSubjectClientApi.ecommerceModuleStoreFindByIdAttributeFindByIdUpdate,
    { ...attribute, data: { adminTitle: "Edited" } },
  ),
  action(
    "DELETE",
    `/stores/${storeId}/attributes/${attributeId}`,
    "91750026-b50b-4189-9e6c-493028886ce4",
    rbacModuleSubjectServerApi.ecommerceModuleStoreFindByIdAttributeFindByIdDelete,
    rbacModuleSubjectClientApi.ecommerceModuleStoreFindByIdAttributeFindByIdDelete,
    { ...attribute },
  ),
  action(
    "POST",
    `/stores/${storeId}/attribute-links`,
    "a00eb3a2-71af-4f5a-87ae-068af9117c0e",
    rbacModuleSubjectServerApi.ecommerceModuleStoreFindByIdAttributeLinkCreate,
    rbacModuleSubjectClientApi.ecommerceModuleStoreFindByIdAttributeLinkCreate,
    { ...store, data: { attributeId } },
  ),
  action(
    "PATCH",
    `/stores/${storeId}/attribute-links/${linkId}`,
    "d4bfc54e-914c-4239-bde3-0b6371700808",
    rbacModuleSubjectServerApi.ecommerceModuleStoreFindByIdAttributeLinkFindByIdUpdate,
    rbacModuleSubjectClientApi.ecommerceModuleStoreFindByIdAttributeLinkFindByIdUpdate,
    { ...store, linkId, data: { orderIndex: 2 } },
  ),
  action(
    "DELETE",
    `/stores/${storeId}/attribute-links/${linkId}`,
    "fc1f6292-d777-40ea-924e-4d3de8f95b52",
    rbacModuleSubjectServerApi.ecommerceModuleStoreFindByIdAttributeLinkFindByIdDelete,
    rbacModuleSubjectClientApi.ecommerceModuleStoreFindByIdAttributeLinkFindByIdDelete,
    { ...store, linkId },
  ),
  action(
    "POST",
    `/stores/${storeId}/products/${productId}/attribute-links`,
    "1319c24c-00ab-4719-8226-00b7c245e477",
    rbacModuleSubjectServerApi.ecommerceModuleStoreFindByIdProductFindByIdAttributeLinkCreate,
    rbacModuleSubjectClientApi.ecommerceModuleStoreFindByIdProductFindByIdAttributeLinkCreate,
    { ...store, ...product, data: { attributeId } },
  ),
  action(
    "PATCH",
    `/stores/${storeId}/products/${productId}/attribute-links/${linkId}`,
    "a0681873-6ce5-43bd-961a-151a6aefc219",
    rbacModuleSubjectServerApi.ecommerceModuleStoreFindByIdProductFindByIdAttributeLinkFindByIdUpdate,
    rbacModuleSubjectClientApi.ecommerceModuleStoreFindByIdProductFindByIdAttributeLinkFindByIdUpdate,
    { ...store, ...product, linkId, data: { orderIndex: 2 } },
  ),
  action(
    "DELETE",
    `/stores/${storeId}/products/${productId}/attribute-links/${linkId}`,
    "d0762d5e-4e63-445a-9cb4-f554c30ca53b",
    rbacModuleSubjectServerApi.ecommerceModuleStoreFindByIdProductFindByIdAttributeLinkFindByIdDelete,
    rbacModuleSubjectClientApi.ecommerceModuleStoreFindByIdProductFindByIdAttributeLinkFindByIdDelete,
    { ...store, ...product, linkId },
  ),
  action(
    "POST",
    `/stores/${storeId}/offers/${offerId}/attribute-links`,
    "c1abfc4c-5799-4ce5-8c4e-6b484451a464",
    rbacModuleSubjectServerApi.ecommerceModuleStoreFindByIdOfferFindByIdAttributeLinkCreate,
    rbacModuleSubjectClientApi.ecommerceModuleStoreFindByIdOfferFindByIdAttributeLinkCreate,
    { ...offer, data: { attributeId } },
  ),
  action(
    "PATCH",
    `/stores/${storeId}/offers/${offerId}/attribute-links/${linkId}`,
    "bb521399-ba47-4973-9a82-4fdc0baff087",
    rbacModuleSubjectServerApi.ecommerceModuleStoreFindByIdOfferFindByIdAttributeLinkFindByIdUpdate,
    rbacModuleSubjectClientApi.ecommerceModuleStoreFindByIdOfferFindByIdAttributeLinkFindByIdUpdate,
    { ...offer, linkId, data: { orderIndex: 2 } },
  ),
  action(
    "DELETE",
    `/stores/${storeId}/offers/${offerId}/attribute-links/${linkId}`,
    "b399ad64-8957-4ea1-97c7-ef958755c1f3",
    rbacModuleSubjectServerApi.ecommerceModuleStoreFindByIdOfferFindByIdAttributeLinkFindByIdDelete,
    rbacModuleSubjectClientApi.ecommerceModuleStoreFindByIdOfferFindByIdAttributeLinkFindByIdDelete,
    { ...offer, linkId },
  ),
  action(
    "POST",
    `/stores/${storeId}/attributes/${attributeId}/keys`,
    "06738cdc-491d-4042-9fda-5cb4510cdf47",
    rbacModuleSubjectServerApi.ecommerceModuleStoreFindByIdAttributeFindByIdKeyCreate,
    rbacModuleSubjectClientApi.ecommerceModuleStoreFindByIdAttributeFindByIdKeyCreate,
    { ...attribute, data: { attributeKeyId: randomUUID() } },
  ),
  action(
    "PATCH",
    `/stores/${storeId}/attributes/${attributeId}/keys/${linkId}`,
    "d4a87091-c224-485d-9488-fb0f0ecd78d2",
    rbacModuleSubjectServerApi.ecommerceModuleStoreFindByIdAttributeFindByIdKeyFindByIdUpdate,
    rbacModuleSubjectClientApi.ecommerceModuleStoreFindByIdAttributeFindByIdKeyFindByIdUpdate,
    { ...attribute, linkId, data: { orderIndex: 2 } },
  ),
  action(
    "DELETE",
    `/stores/${storeId}/attributes/${attributeId}/keys/${linkId}`,
    "36f5a40b-7915-4a53-8c9f-ad0d311f96d0",
    rbacModuleSubjectServerApi.ecommerceModuleStoreFindByIdAttributeFindByIdKeyFindByIdDelete,
    rbacModuleSubjectClientApi.ecommerceModuleStoreFindByIdAttributeFindByIdKeyFindByIdDelete,
    { ...attribute, linkId },
  ),
  action(
    "POST",
    `/stores/${storeId}/attributes/${attributeId}/currencies`,
    "c052b6d0-d43b-4c2d-96ca-d98e4c9c6b82",
    rbacModuleSubjectServerApi.ecommerceModuleStoreFindByIdAttributeFindByIdCurrencyCreate,
    rbacModuleSubjectClientApi.ecommerceModuleStoreFindByIdAttributeFindByIdCurrencyCreate,
    { ...attribute, data: { billingModuleCurrencyId: randomUUID() } },
  ),
  action(
    "PATCH",
    `/stores/${storeId}/attributes/${attributeId}/currencies/${linkId}`,
    "ab125493-a842-4cd7-aec5-6b2eb9e1ce7d",
    rbacModuleSubjectServerApi.ecommerceModuleStoreFindByIdAttributeFindByIdCurrencyFindByIdUpdate,
    rbacModuleSubjectClientApi.ecommerceModuleStoreFindByIdAttributeFindByIdCurrencyFindByIdUpdate,
    { ...attribute, linkId, data: { orderIndex: 2 } },
  ),
  action(
    "DELETE",
    `/stores/${storeId}/attributes/${attributeId}/currencies/${linkId}`,
    "9163d4eb-40cc-4c5c-bc08-0afde919fcac",
    rbacModuleSubjectServerApi.ecommerceModuleStoreFindByIdAttributeFindByIdCurrencyFindByIdDelete,
    rbacModuleSubjectClientApi.ecommerceModuleStoreFindByIdAttributeFindByIdCurrencyFindByIdDelete,
    { ...attribute, linkId },
  ),
];
const values = [
  action(
    "POST",
    `/stores/${storeId}/attributes`,
    "157461be-ba67-4c47-adaf-b883c33e4010",
    rbacModuleSubjectServerApi.ecommerceModuleStoreFindByIdAttributeSet,
    rbacModuleSubjectClientApi.ecommerceModuleStoreFindByIdAttributeSet,
    { ...store, data: value },
  ),
  action(
    "POST",
    `/products/${productId}/attributes`,
    "6a9c34e4-bb85-4c23-9b93-1b5f170e7384",
    rbacModuleSubjectServerApi.ecommerceModuleProductFindByIdAttributeSet,
    rbacModuleSubjectClientApi.ecommerceModuleProductFindByIdAttributeSet,
    { ...product, data: value },
  ),
  action(
    "POST",
    `/stores/${storeId}/offers/${offerId}/attributes`,
    "5a8e7e36-983a-4557-b2d7-490006d270e8",
    rbacModuleSubjectServerApi.ecommerceModuleStoreFindByIdOfferFindByIdAttributeSet,
    rbacModuleSubjectClientApi.ecommerceModuleStoreFindByIdOfferFindByIdAttributeSet,
    { ...offer, data: value },
  ),
];
const actions = [...writes, ...values];

it("routes both SDKs through each independent catalogue permission", async () => {
  const rollback = new Error("Discard outsider and store");
  const documentDescriptor = Object.getOwnPropertyDescriptor(
    globalThis,
    "document",
  );
  try {
    await withConsistencyTransaction(getDrizzle({}), async () => {
      const { subject, session } = await walletSessions();

      const outsider = await session(null);
      const { role } = subject.module;
      const { permission, rolesToPermissions } = role.module;
      const restricted = await role.create({
        data: { slug: randomUUID(), title: "Catalogue maintainers" },
      });
      // The scenario transport supplies the real signed session to the mounted Hono app.
      Object.defineProperty(globalThis, "document", {
        configurable: true,
        value: { cookie: "" },
      });

      const prefix = outsider.path + "/ecommerce-module";
      const observed: Array<[string, string, number]> = [];
      jest
        .spyOn(globalThis, "fetch")
        .mockImplementation(async (input, init) => {
          const url = String(input);
          const { pathname, search } = new URL(url);
          if (
            ![rbacModuleSubjectClientHost, rbacModuleSubjectServerHost].some(
              (origin) => url.startsWith(origin + prefix),
            )
          )
            throw new Error("Unexpected catalogue request");
          const method = init?.method ?? "GET";
          const response = await outsider.request(
            pathname + search,
            method,
            init?.body ? JSON.parse(String(init.body)) : undefined,
          );
          observed.push([method, url, response.status]);
          return response;
        });
      const found = new Set<string>();
      for (const { method, suffix, permissionId, request } of actions) {
        const path = prefix + suffix;
        const match = await permission.resolveByRoute({
          permission: { type: "HTTP", route: path, method },
        });
        expect(match.permission?.id).toBe(permissionId);
        found.add(permissionId);

        await rolesToPermissions.create({
          data: { permissionId, roleId: restricted.id },
        });
        await request(outsider.id);
        expect(observed.splice(0)).toEqual([
          [method, rbacModuleSubjectServerHost + path, 403],
          [method, rbacModuleSubjectClientHost + path, 403],
        ]);
      }
      expect(found.size).toBe(31);
      for (const legacy of ["catalogue-mutations", "catalogue-attributes"]) {
        const old = await permission.resolveByRoute({
          permission: {
            type: "HTTP",
            method: "POST",
            route: prefix + "/" + legacy,
          },
        });
        expect(old.permission).toBeFalsy();
      }
      throw rollback;
    });
  } catch (error) {
    if (error !== rollback) throw error;
  } finally {
    jest.restoreAllMocks();
    queryClient.clear();
    if (documentDescriptor)
      Object.defineProperty(globalThis, "document", documentDescriptor);
    else Reflect.deleteProperty(globalThis, "document");
  }
}, 60000);

it.each([
  {
    legacy: "1b58fa17-a633-457a-997f-c791bc3245e5",
    split: writes,
    restricted: "ca0abf0b-6adb-4f77-8d53-ca52060898ff",
  },
  {
    legacy: "6063a749-15de-4ba3-9573-70973d2ab456",
    split: values,
    restricted: "5a8e7e36-983a-4557-b2d7-490006d270e8",
  },
])(
  "installs, upgrades and restores grants for $legacy",
  async ({ legacy, split, restricted }) => {
    const directory = await mkdtemp(join(tmpdir(), "sps-613-permissions-"));
    try {
      const child = spawnSync(
        "bun",
        [
          "--no-env-file",
          join(__dirname, "../../../test-utils/permission-transfer.ts"),
          directory,
          legacy,
          restricted,
          ...split.map(({ permissionId }) => permissionId),
        ],
        {
          cwd: join(__dirname, "../../../../.."),
          env: { ...process.env, NODE_ENV: "test" },
          encoding: "utf8",
          timeout: 60000,
        },
      );
      if (child.error) throw child.error;
      if (child.status !== 0 || child.signal) {
        throw new Error(child.stderr || String(child.signal ?? child.status));
      }
      const report = JSON.parse(child.stdout.trim().split("\n").at(-1)!);
      expect(report).toEqual({ installed: split.length, restored: 2 });
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  },
  65000,
);
