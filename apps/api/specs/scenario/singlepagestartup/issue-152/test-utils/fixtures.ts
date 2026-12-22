import type { IModel as ICurrency } from "@sps/billing/models/currency/sdk/model";
import type { IModel as IProduct } from "@sps/ecommerce/models/product/sdk/model";
import type { IModel as IStore } from "@sps/ecommerce/models/store/sdk/model";
import type { IResult as ISubjectResult } from "@sps/rbac/models/subject/sdk/server";
import { cleanScenarioRecords } from "../../../test-utils/cleanup";
import { expectOk } from "./http";

interface ICartBuyer {
  subjectId: string;
  jwt: string;
}

async function deleteEntity(path: string, id: string): Promise<void> {
  await expectOk({
    method: "DELETE",
    path: `${path}/${id}`,
    includeSecret: true,
  });
}

export type TCartScenarioFixtures = {
  currency: ICurrency;
  store: IStore;
  product: IProduct;
  currencyId: string;
  storeId: string;
  productId: string;
  attributeId: string;
  attributeKeyId: string;
  productsToAttributesId: string;
  attributeKeysToAttributesId: string;
  attributesToBillingModuleCurrenciesId: string;
  cleanup: () => Promise<void>;
};

export async function createCartScenarioFixtures(
  unitPrice = 200,
): Promise<TCartScenarioFixtures> {
  const cleanupTasks: Array<() => Promise<void>> = [];

  async function createRecord<T extends { id: string }>(
    path: string,
    data: Record<string, unknown>,
    shared = false,
  ): Promise<T> {
    const result = await expectOk<{ data?: T }>({
      method: "POST",
      path,
      includeSecret: true,
      data,
    });
    const record = result.payload?.data;

    if (!record?.id) {
      throw new Error(
        `Create response does not contain entity id for ${path}: ${JSON.stringify(result.payload)}`,
      );
    }
    if (!shared) {
      cleanupTasks.unshift(() => deleteEntity(path, record.id));
    }

    return record;
  }

  async function cleanup() {
    await cleanScenarioRecords(cleanupTasks);
  }

  const randomSuffix = Date.now().toString(36);

  try {
    const currency = await createRecord<ICurrency>("/api/billing/currencies", {
      slug: `scenario-currency-${randomSuffix}`,
      symbol: "$",
      title: `scenario-currency-${randomSuffix}`,
      isDefault: false,
    });
    const store = await createRecord<IStore>("/api/ecommerce/stores", {});
    const product = await createRecord<IProduct>("/api/ecommerce/products", {});
    const offer = await createRecord("/api/ecommerce/stores-to-products", {
      storeId: store.id,
      productId: product.id,
      sku: `scenario-offer-${randomSuffix}`,
      variant: "default",
    });

    const price = await createRecord("/api/ecommerce/attributes", {
      number: String(unitPrice),
    });
    const priceKey = await createRecord("/api/ecommerce/attribute-keys", {
      type: "price",
      field: "number",
    });

    const productPrice = await createRecord(
      "/api/ecommerce/products-to-attributes",
      { productId: product.id, attributeId: price.id },
    );
    await createRecord("/api/ecommerce/stores-to-products-to-attributes", {
      storesToProductsId: offer.id,
      attributeId: price.id,
    });
    const priceKeyLink = await createRecord(
      "/api/ecommerce/attribute-keys-to-attributes",
      { attributeKeyId: priceKey.id, attributeId: price.id },
    );
    const priceCurrency = await createRecord(
      "/api/ecommerce/attributes-to-billing-module-currencies",
      { attributeId: price.id, billingModuleCurrencyId: currency.id },
    );

    for (const { slug, field, data } of [
      {
        slug: "price_formula",
        field: "formula",
        data: { formula: "unit_price * quantity" },
      },
      {
        slug: "formula_version",
        field: "string",
        data: { string: { en: "1" } },
      },
    ]) {
      // Canonical attribute keys are shared across products and offers.
      const key = await createRecord(
        "/api/ecommerce/attribute-keys/find-or-create",
        { slug, type: "feature", field },
        true,
      );
      const value = await createRecord("/api/ecommerce/attributes", data);
      await createRecord("/api/ecommerce/attribute-keys-to-attributes", {
        attributeKeyId: key.id,
        attributeId: value.id,
      });
      await createRecord("/api/ecommerce/products-to-attributes", {
        productId: product.id,
        attributeId: value.id,
      });
    }

    return {
      currency,
      store,
      product,
      currencyId: currency.id,
      storeId: store.id,
      productId: product.id,
      attributeId: price.id,
      attributeKeyId: priceKey.id,
      productsToAttributesId: productPrice.id,
      attributeKeysToAttributesId: priceKeyLink.id,
      attributesToBillingModuleCurrenciesId: priceCurrency.id,
      cleanup,
    };
  } catch (error) {
    await cleanup();
    throw error;
  }
}

export async function createCartOrder({
  subjectId,
  jwt,
  productId,
  storeId,
  currencyId,
  quantity,
}: {
  subjectId: string;
  jwt: string;
  productId: string;
  storeId: string;
  currencyId: string;
  quantity: number;
}) {
  return expectOk({
    method: "POST",
    path: `/api/rbac/subjects/${subjectId}/ecommerce-module/orders`,
    token: jwt,
    data: {
      productId,
      quantity,
      storeId,
      billingModule: {
        currency: {
          id: currencyId,
        },
      },
    },
  });
}

export async function createCartGuest(buyerId: string) {
  // No cookies or Authorization header: init creates a new anonymous visitor.
  const init = await expectOk<{
    data: ISubjectResult["IAuthenticationInitResult"];
  }>({
    method: "GET",
    path: "/api/rbac/subjects/authentication/init",
  });
  const jwt = init.payload.data?.jwt;
  if (!jwt) throw new Error("Missing guest token");
  const readGuest = () =>
    expectOk<{ data: ISubjectResult["IAuthenticationMeResult"] }>({
      method: "GET",
      path: "/api/rbac/subjects/authentication/me",
      token: jwt,
    });
  const { data: guest } = (await readGuest()).payload;
  if (!guest?.id || guest.id === buyerId || guest.authenticated !== false)
    throw new Error("Expected an independent anonymous visitor");
  return {
    subjectId: guest.id,
    jwt,
    async cleanup() {
      await deleteEntity("/api/rbac/subjects", guest.id);
      if ((await readGuest()).payload.data !== null)
        throw new Error("The scenario guest is still present");
    },
  };
}

async function getCartOrders(
  { subjectId, jwt }: ICartBuyer,
  includeCartDetails = false,
) {
  const result = await expectOk<{
    data: ISubjectResult["IEcommerceModuleOrderListResult"];
  }>({
    method: "GET",
    path:
      `/api/rbac/subjects/${subjectId}/ecommerce-module/orders` +
      (includeCartDetails ? "?includeCartDetails=true" : ""),
    token: jwt,
  });
  if (!Array.isArray(result.payload?.data))
    throw new Error("Missing cart list");
  return result.payload.data;
}

export async function getCartQuantityRaw({ subjectId, jwt }: ICartBuyer) {
  const result = await expectOk<{ data: number }>({
    method: "GET",
    path: `/api/rbac/subjects/${subjectId}/ecommerce-module/orders/quantity`,
    token: jwt,
  });
  if (typeof result.payload?.data !== "number")
    throw new Error("Missing cart quantity");
  return result.payload.data;
}

export async function readCart(buyer: ICartBuyer) {
  const [orders, details, quantity, totals] = await Promise.all([
    getCartOrders(buyer),
    getCartOrders(buyer, true),
    getCartQuantityRaw(buyer),
    expectOk<{ data: ISubjectResult["IEcommerceModuleOrderTotalResult"] }>({
      method: "GET",
      path: `/api/rbac/subjects/${buyer.subjectId}/ecommerce-module/orders/total`,
      token: buyer.jwt,
    }),
  ]);
  return { orders, details, quantity, totals: totals.payload.data };
}

export async function requireEmptyCart(buyer: ICartBuyer) {
  if ((await getCartOrders(buyer)).length) {
    throw new Error("Use a dedicated scenario buyer with an empty cart");
  }
}

export async function removeFixtureCart(buyer: ICartBuyer, productId: string) {
  const orders = await getCartOrders(buyer, true);
  const owned = orders.filter(
    ({ id, cartDetails }) =>
      id &&
      cartDetails?.lines.length === 1 &&
      cartDetails.lines[0].productId === productId,
  );
  for (const order of owned) {
    await expectOk({
      method: "DELETE",
      path: `/api/rbac/subjects/${buyer.subjectId}/ecommerce-module/orders/${order.id}`,
      token: buyer.jwt,
    });
  }
  await requireEmptyCart(buyer);
}
