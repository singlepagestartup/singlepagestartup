import type { IContentReadContext } from "@sps/shared-frontend-api";
import { api as attributeKeyApi } from "@sps/ecommerce/models/attribute-key/sdk/server";
import { api as attributeApi } from "@sps/ecommerce/models/attribute/sdk/server";
import { api as attributeKeysToAttributesApi } from "@sps/ecommerce/relations/attribute-keys-to-attributes/sdk/server";
import { api as productsToAttributesApi } from "@sps/ecommerce/relations/products-to-attributes/sdk/server";
import { publishAttributes } from "./attributes";

it("prints only typed public feature values with their displayed labels", async () => {
  const keys = [
    {
      id: "material",
      type: "feature",
      field: "string",
      title: { en: "Material" },
    },
    { id: "mass", type: "feature", field: "number", title: { en: "Mass" } },
    {
      id: "refillable",
      type: "feature",
      field: "boolean",
      title: { en: "Refillable" },
    },
    { id: "price", type: "price", field: "number", title: { en: "Price" } },
    {
      id: "price_formula",
      type: "feature",
      field: "formula",
      title: { en: "Formula" },
    },
    { id: "api-key", type: "", field: "string", title: { en: "API key" } },
  ].map((key) => ({ ...key, slug: key.id, variant: "default" }));
  const attributes = [
    { id: "material", string: { en: "Steel" } },
    { id: "mass", number: "2.5" },
    { id: "refillable", boolean: false },
    { id: "price", number: "87654" },
    { id: "price_formula", formula: "secret_formula" },
    { id: "api-key", string: { en: "secret_key" } },
  ].map((value) => ({
    ...value,
    variant: "default",
    adminTitle: "Private label",
  }));
  const context = {
    language: "en",
    pathname: "/ecommerce/products/fixture",
    routeRecord: () => undefined,
    find: async (read) => {
      if (read === productsToAttributesApi.find) {
        return attributes.map(({ id }) => ({
          id,
          variant: "default",
          productId: "product",
          attributeId: id,
        }));
      }
      if (read === attributeKeysToAttributesApi.find) {
        return keys.map(({ id }) => ({
          id,
          variant: "default",
          attributeKeyId: id,
          attributeId: id,
        }));
      }
      if (read === attributeKeyApi.find) {
        return keys;
      }
      if (read === attributeApi.find) {
        return attributes;
      }
      throw new Error("Unexpected content SDK");
    },
    read: jest.fn(),
  } satisfies IContentReadContext;

  const result = await publishAttributes(context, {
    id: "product",
    variant: "default",
  });
  const values = JSON.stringify(result);
  expect(values).toContain("Material: Steel");
  expect(values).toContain("Mass: 2.5");
  expect(values).toContain("Refillable: No");
  expect(values).not.toMatch(/87654|secret_formula|secret_key|Private label/);
});
