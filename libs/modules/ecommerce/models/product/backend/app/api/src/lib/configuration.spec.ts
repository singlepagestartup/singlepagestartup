/**
 * BDD Suite: ecommerce product configuration.
 *
 * Given: suite fixtures and test doubles are prepared for deterministic behavior.
 * When: a scenario action from this suite is executed.
 * Then: assertions verify expected observable behavior and contracts.
 */

import { Configuration } from "./configuration";

describe("ecommerce product configuration", () => {
  it("defines product seed metadata and slug filter", () => {
    const repository = new Configuration().getConfiguration().repository;

    expect(repository.seed.module).toBe("ecommerce");
    expect(repository.seed.name).toBe("product");
    expect(repository.seed.type).toBe("model");

    const slugFilter = repository.seed.filters?.find(
      (filter) => filter.column === "slug",
    );

    expect(slugFilter).toBeDefined();
    expect(
      slugFilter?.value({
        seeds: [],
        entity: {
          dump: {
            slug: "product-slug",
          },
        },
      } as any),
    ).toBe("product-slug");
  });
});

it("normalizes legacy short descriptions for reads and writes and preserves the full editor document", () => {
  const { insertSchema, selectSchema } = new Configuration().getConfiguration()
    .repository;
  const legacy = JSON.stringify({
    type: "doc",
    content: [
      { type: "paragraph", content: [{ type: "text", text: "First line" }] },
      { type: "paragraph", content: [{ type: "text", text: "Second line" }] },
    ],
  });
  const descriptions = {
    shortDescription: {
      en: legacy,
      ru: "500 токенов",
      fr: '{"label":"un texte"}',
    },
    description: { en: legacy },
  };
  const expected = {
    shortDescription: {
      en: "First line\nSecond line",
      ru: "500 токенов",
      fr: '{"label":"un texte"}',
    },
    description: { en: legacy },
  };
  expect(insertSchema.parse(descriptions)).toMatchObject(expected);
  expect(
    selectSchema
      .pick({ shortDescription: true, description: true })
      .parse(descriptions),
  ).toEqual(expected);
  expect(insertSchema.partial().parse({ slug: "example" }).slug).toBe(
    "example",
  );
});
