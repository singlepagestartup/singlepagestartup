/**
 * BDD Scenario: публичное чтение характеристик предложения.
 * Given владелец добавил объём к предложению своего магазина,
 * When гость открывает карточку и запрашивает характеристики через SDK,
 * Then он читает объём. После ограничения чтения по роли значение доступно
 * только назначенному покупателю. Права на изменение остаются у владельца.
 */
import { expect, test } from "bun:test";
import { api as ecommerceModuleAttributeApi } from "@sps/ecommerce/models/attribute/sdk/server";
import { api as ecommerceModuleStoresToProductsToAttributesApi } from "@sps/ecommerce/relations/stores-to-products-to-attributes/sdk/server";
import { api as rbacModuleSubjectApi } from "@sps/rbac/models/subject/sdk/server";
import { browserVisitors } from "../authentication/visitors.mjs";
import { createProductStore } from "../store-product-fixture";
import { steps } from "./steps.mjs";

const visitors = browserVisitors();

async function member() {
  const { page, id } = await visitors.arrive();
  const [response] = await Promise.all([
    page.waitForResponse(
      async (r) => {
        if (
          r.request().method() !== "GET" ||
          r.url() !==
            visitors.servers.api + "/api/rbac/subjects/authentication/me" ||
          !r.ok()
        )
          return false;
        const session = await r.json().catch(() => null);
        return session?.data?.authenticated === true && session.data.id === id;
      },
      { timeout: 120000 },
    ),
    steps.register(page, visitors.servers, visitors.account()),
  ]);
  const authorization = await response.request().headerValue("authorization");
  expect(Boolean(authorization)).toBe(true);
  return { page, id, options: { headers: { authorization } } };
}

test("store.product-access · Гость читает объём предложения, изменить его может только владелец", async () => {
  const merchant = await member();
  const store = await createProductStore(merchant.id);
  try {
    const product = await steps.createPhysicalProduct(merchant.page, {
      storeSlug: store.slug,
      title: store.title,
      price: "125,50",
    });
    const host = visitors.servers.api;
    const anonymous = { credentials: "omit" };
    const setVolume = ({ id, options }, number) =>
      rbacModuleSubjectApi.ecommerceModuleStoreFindByIdOfferFindByIdAttributeSet(
        {
          host,
          id,
          options,
          ecommerceModuleStoreId: store.id,
          ecommerceModuleOfferId: product.offerId,
          data: {
            key: store.attributeKey,
            type: "feature",
            field: "number",
            number,
          },
        },
      );
    const volume = await setVolume(merchant, "350");
    const guest = await visitors.arrive();
    await steps.openStoreProduct(guest.page, product);
    expect(await steps.readProductPrice(guest.page, "RUB")).toMatchObject({
      card: "125,5 ₽",
    });
    const links = (options, metadataOnly = false) =>
      ecommerceModuleStoresToProductsToAttributesApi.find({
        options,
        metadataOnly,
        params: {
          filters: {
            and: [
              {
                column: "storesToProductsId",
                method: "eq",
                value: product.offerId,
              },
            ],
          },
        },
      });
    const visible = await links(anonymous);
    const link = visible.find((item) => item.attributeId === volume.id);
    expect(link).toMatchObject({ storesToProductsId: product.offerId });
    const readVolume = (options) =>
      ecommerceModuleAttributeApi.findById({
        options,
        id: link.attributeId,
      });
    expect((await readVolume(anonymous)).number).toBe("350");

    await expect(
      setVolume({ id: merchant.id, options: anonymous }, "500"),
    ).rejects.toMatchObject({ status: 401 });
    const buyer = await member();
    await store.restrictAttributeRead(link.id, buyer.id);
    // The collection can list IDs. Only the detail request may expose the endpoints.
    const metadata = await links(anonymous, true);
    for (const row of metadata) {
      expect(row).not.toHaveProperty("attributeId");
      expect(row).not.toHaveProperty("storesToProductsId");
    }
    expect(await links(anonymous)).toEqual(
      visible.filter((item) => item.id !== link.id),
    );
    await expect(readVolume(anonymous)).rejects.toMatchObject({ status: 403 });
    expect(await links(buyer.options)).toContainEqual(link);
    await expect(setVolume(buyer, "600")).rejects.toMatchObject({
      status: 403,
    });
    expect((await readVolume(buyer.options)).number).toBe("350");
  } finally {
    await store.cleanup();
  }
}, 300000);
