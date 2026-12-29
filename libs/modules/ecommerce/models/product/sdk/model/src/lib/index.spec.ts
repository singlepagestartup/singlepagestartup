/**
 * BDD Suite: Product input validation.
 * Given: an administrator creates or edits a product.
 * When: the SDK validates the form values.
 * Then: each short description is optional and an explicit kind must be nonempty.
 */
import { insertSchema, selectSchema } from "./index";

describe("optional Product short descriptions", () => {
  it("allows creation when the administrator leaves both inputs untouched", () => {
    const product = insertSchema.parse({
      shortDescription: { ru: undefined, en: undefined },
    });
    expect(product.shortDescription.ru).toBeUndefined();
    expect(product.shortDescription.en).toBeUndefined();
  });

  it("preserves a translation when the other input is untouched during editing", () => {
    const changes = insertSchema.partial().parse({
      shortDescription: { ru: "Дубовый стул", en: undefined },
    });
    expect(changes.shortDescription?.ru).toBe("Дубовый стул");
    expect(changes.shortDescription?.en).toBeUndefined();
  });

  it("rejects a non-text translation", () => {
    expect(
      insertSchema.safeParse({ shortDescription: { en: 123 } }).success,
    ).toBe(false);
  });
});

describe("extensible Product classification", () => {
  it.each([
    "physical",
    "digital",
    "service",
    "tax",
    "commission",
    "startup-membership",
  ])("accepts %s through the owning model schema", (kind) => {
    const input = insertSchema.parse({
      kind,
      slug: "example",
      adminTitle: "Example",
    });
    expect(input.kind).toBe(kind);
    expect(selectSchema.shape.kind.parse(kind)).toBe(kind);
  });

  it("keeps the database default and rejects an empty explicit classification", () => {
    expect(
      insertSchema.parse({ slug: "example", adminTitle: "Example" }).kind,
    ).toBeUndefined();
    expect(
      insertSchema.safeParse({
        kind: "  ",
        slug: "example",
        adminTitle: "Example",
      }).success,
    ).toBe(false);
  });
});
