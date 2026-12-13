import { insertSchema, selectSchema } from ".";

describe("File alternative text", () => {
  const file = "/public/file-storage/static/poppies.png";
  const updateSchema = insertSchema.partial();

  it("preserves translation keys and an explicitly decorative language", () => {
    const alt = { de: "Blühender Mohn", fr: "" };

    expect(insertSchema.parse({ file, alt }).alt).toEqual(alt);
    expect(selectSchema.shape.alt.parse(alt)).toEqual(alt);
  });

  it("normalizes plain text from older inputs and snapshots", () => {
    const alt = 'Poppies: "Papaver"';

    expect(insertSchema.parse({ file, alt }).alt).toEqual({ und: alt });
    expect(updateSchema.parse({ alt: "" }).alt).toEqual({ und: "" });
  });

  it("keeps omission, an empty object, and an explicit null distinct", () => {
    expect(updateSchema.parse({ adminTitle: "Poppies" })).not.toHaveProperty(
      "alt",
    );
    expect(updateSchema.parse({ alt: {} }).alt).toEqual({});
    expect(updateSchema.parse({ alt: null }).alt).toBeNull();
  });

  it("rejects arrays and localized values that are not strings", () => {
    expect(updateSchema.safeParse({ alt: ["Poppies"] }).success).toBe(false);
    expect(updateSchema.safeParse({ alt: { en: 2 } }).success).toBe(false);
  });
});
