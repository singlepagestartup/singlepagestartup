import { Service } from "./access";
import { route as productRoute } from "@sps/ecommerce/models/product/sdk/model";
import { route as offerRoute } from "@sps/ecommerce/relations/stores-to-products/sdk/model";

it("selects only offers whose Product and Store Offer are independently readable, including after revocation", async () => {
  const visible = { id: "visible", productId: "catalog" };
  const sibling = { id: "sibling", productId: "catalog" };
  const serviceOffer = { id: "delivery", productId: "service" };
  const paths = new Set([
    `${offerRoute}/visible`,
    `${productRoute}/catalog`,
    `${offerRoute}/delivery`,
  ]);
  const canReadRecords = jest.fn(
    async (_subjectId, requested: string[]) =>
      new Set(requested.filter((route) => paths.has(route))),
  );
  const access = new Service({
    isAuthorizedService: { canReadRecords },
    modules: {
      ecommerce: {
        storesToProducts: { find: jest.fn().mockResolvedValue([serviceOffer]) },
      },
    },
  } as never);
  expect(await access.chooseOffers("buyer", [visible, sibling], [])).toEqual([
    visible,
  ]);
  await expect(
    access.chooseOffers("buyer", [visible, sibling], [serviceOffer.id]),
  ).rejects.toThrow("unavailable");
  paths.add(`${productRoute}/service`);
  expect(
    await access.chooseOffers("buyer", [visible, sibling], [serviceOffer.id]),
  ).toEqual([visible]);
  paths.delete(`${productRoute}/catalog`);
  expect(await access.chooseOffers("buyer", [visible, sibling], [])).toEqual(
    [],
  );
});
