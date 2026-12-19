import {
  defineMarkdownModel,
  type IContentReadContext,
  type IContentRecord,
} from "@sps/shared-frontend-api";
import { api as ecommerceModuleProductApi } from "@sps/ecommerce/models/product/sdk/server";
import { api as ecommerceModuleStoreApi } from "@sps/ecommerce/models/store/sdk/server";
import { content as ecommerceModuleStoreContent } from "@sps/ecommerce/models/store/frontend/markdown";
import { api as ecommerceModuleStoresToProductsApi } from "@sps/ecommerce/relations/stores-to-products/sdk/server";
import { serviceDetail, serviceList } from "./service-offers";

const store = { id: "store", variant: "primary" };
const service = { id: "service", variant: "default", kind: "service" };
const second = { id: "second", variant: "default", kind: "service" };
const offer = {
  id: "public-offer",
  variant: "default",
  storeId: store.id,
  productId: service.id,
  settings: { standalone: true },
};

afterEach(() => {
  jest.restoreAllMocks();
});

function fixture({
  product = service,
  stores = [store],
  offers = [offer],
  products = [service],
}: {
  product?: IContentRecord;
  stores?: IContentRecord[];
  offers?: IContentRecord[];
  products?: IContentRecord[];
} = {}) {
  const find = jest.fn(
    async (read: Parameters<IContentReadContext["find"]>[0]) => {
      if (read === ecommerceModuleStoreApi.find) {
        return stores;
      }
      if (read === ecommerceModuleStoresToProductsApi.find) {
        return offers;
      }
      if (read === ecommerceModuleProductApi.find) {
        return products;
      }
      throw new Error("Unexpected content SDK");
    },
  );
  const context = {
    find,
    pathname: "/work/services",
    language: "en",
    routeRecord: () => product,
    read: jest.fn(),
  } satisfies IContentReadContext;
  return { context, find };
}

it("preserves public offer order and links to this service page's detail route", async () => {
  const { context } = fixture({
    offers: [
      { ...offer, id: "second-offer", productId: second.id },
      offer,
      { ...offer, id: "duplicate" },
      {
        ...offer,
        id: "closed",
        productId: "closed-service",
        settings: { standalone: true, closedForNewOrders: true },
      },
      { ...offer, id: "foreign", storeId: "elsewhere", productId: "foreign" },
      { ...offer, id: "physical", productId: "physical" },
      { ...offer, id: "hidden", productId: "hidden" },
    ],
    products: [
      service,
      second,
      { ...service, id: "closed-service" },
      { ...service, id: "foreign" },
      { ...service, id: "physical", kind: "physical" },
      { ...service, id: "hidden", variant: "hidden" },
    ],
  });

  await expect(serviceList(context)).resolves.toEqual(
    [second, service].map(({ id }) => ({
      source: "ecommerce/models/product",
      id,
      view: "card",
      linkPath: "/work/services",
      project: expect.any(Function),
    })),
  );
});

it("removes service details when the standalone offer is removed or closed", async () => {
  await expect(serviceDetail(fixture().context)).resolves.toEqual([
    {
      source: "ecommerce/models/product",
      id: service.id,
      project: expect.any(Function),
    },
  ]);
  for (const offers of [
    [],
    [{ ...offer, settings: { standalone: false } }],
    [{ ...offer, settings: { standalone: true, closedForNewOrders: true } }],
    [{ ...offer, productId: "other-service" }],
  ]) {
    await expect(serviceDetail(fixture({ offers }).context)).resolves.toEqual(
      [],
    );
  }
});

it.each(["hidden", "sold"])(
  "omits a %s SKU from the bookable service route",
  async (variant) => {
    const { context, find } = fixture({ product: { ...service, variant } });
    await expect(serviceDetail(context)).resolves.toEqual([]);
    expect(find).not.toHaveBeenCalled();
  },
);

it("omits services when Startup disables the selected primary store", async () => {
  const effective = defineMarkdownModel(ecommerceModuleStoreContent, {
    variants: { primary: false },
  });
  jest.replaceProperty(
    ecommerceModuleStoreContent,
    "variants",
    effective.variants,
  );
  const { context, find } = fixture({
    stores: [store, { id: "other-store", variant: "default" }],
  });

  await expect(serviceList(context)).resolves.toEqual([]);
  expect(find).toHaveBeenCalledTimes(1);
  expect(find).not.toHaveBeenCalledWith(
    ecommerceModuleStoresToProductsApi.find,
    expect.anything(),
  );
});
