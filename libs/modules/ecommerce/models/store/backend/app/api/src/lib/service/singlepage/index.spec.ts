import { Service } from "./index";
import {
  primaryStoreParams,
  selectPrimaryStore,
} from "@sps/ecommerce/models/store/sdk/model";

it("uses the project's primary store or the only ordinary store", () => {
  const ordinary = { id: "old", variant: "default" };
  const primary = { id: "new", variant: "primary" };
  const delivery = { id: "delivery", variant: "delivery" };
  expect(selectPrimaryStore([ordinary, delivery, primary])).toBe(primary);
  expect(selectPrimaryStore([delivery, ordinary])).toBe(ordinary);
  expect(
    selectPrimaryStore([ordinary, { ...ordinary, id: "another" }]),
  ).toBeUndefined();
  expect(selectPrimaryStore([delivery])).toBeUndefined();
});

it("does not guess between ordinary stores and resolves explicit visible stores separately", async () => {
  const delivery = { id: "delivery-id", variant: "delivery" };
  const service: Service = Object.create(Service.prototype);
  const find = jest
    .fn()
    .mockResolvedValueOnce([{ variant: "default" }, { variant: "default" }])
    .mockResolvedValueOnce([delivery])
    .mockResolvedValueOnce([]);
  Object.assign(service, { find });
  await expect(service.storefront()).rejects.toThrow("Select a primary store");
  expect(find).toHaveBeenNthCalledWith(1, { params: primaryStoreParams });
  await expect(service.storefront(delivery.id)).resolves.toBe(delivery);
  expect(find).toHaveBeenNthCalledWith(2, {
    params: {
      filters: {
        and: [
          { column: "id", method: "eq", value: delivery.id },
          { column: "variant", method: "ne", value: "hidden" },
        ],
      },
      limit: 1,
    },
  });
  await expect(service.storefront("missing")).rejects.toThrow("Not Found");
});

it("lists physical goods and standalone services from the selected store's retail offers", async () => {
  const storeId = "77cc2da7-1e31-4f0c-8702-8e5dff72f76b";
  const fixture = [
    ["board", "physical", {}],
    ["lesson", "service", { standalone: true }],
    ["delivery", "service", {}],
    ["gift", "physical", { initialGrant: true }],
    ["closed", "physical", { closedForNewOrders: true }],
  ] as const;
  const offers = fixture.map(([productId, , settings]) => ({
    id: productId + "-offer",
    storeId,
    productId,
    variant: "default",
    settings,
  }));
  const products = fixture.map(([id, kind]) => ({
    id,
    kind,
    variant: "default",
    slug: id,
    title: { en: id },
  }));
  const findOffers = jest.fn().mockResolvedValue(offers);
  const service: Service = Object.create(Service.prototype);
  Object.assign(service, {
    find: jest.fn().mockResolvedValue([{ id: storeId, variant: "default" }]),
  });
  Object.defineProperty(service, "module", {
    value: {
      storesToProducts: { find: findOffers },
      product: { find: jest.fn().mockResolvedValue(products) },
    },
  });
  const catalog = await service.products(storeId);
  expect(service.find).toHaveBeenCalledWith({
    params: {
      filters: {
        and: [
          { column: "id", method: "eq", value: storeId },
          { column: "variant", method: "ne", value: "hidden" },
        ],
      },
      limit: 1,
    },
  });
  expect(catalog.storeId).toBe(storeId);
  expect(catalog.products.map(({ slug, kind }) => [slug, kind])).toEqual([
    ["board", "physical"],
    ["lesson", "service"],
  ]);
  expect(findOffers.mock.calls[0][0].params.filters.and).toContainEqual({
    column: "storeId",
    method: "eq",
    value: storeId,
  });
});
