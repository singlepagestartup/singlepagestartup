import { storefrontProductPath } from "@sps/ecommerce/models/product/sdk/model";
import { content } from "./registry";

it("allows sold products on public detail routes and in linked cards", () => {
  expect(content.routeSource).toBe("ecommerce.products");
  expect(content.requireExactRead).toBe(true);
  expect(content.variants.sold.fields.status).toEqual({
    en: "Sold",
    ru: "Продано",
  });
  expect(content.variants.sold.card.link.path).toBe(storefrontProductPath);
  expect(content.variants).not.toHaveProperty("hidden");
});
