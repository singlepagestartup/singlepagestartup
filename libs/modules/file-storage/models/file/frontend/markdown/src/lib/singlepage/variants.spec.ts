import { NEXT_PUBLIC_API_SERVICE_URL } from "@sps/shared-utils";
import { internationalization } from "@sps/shared-configuration";
import { content } from "./variants";

const record = {
  id: "media",
  variant: "default",
  alt: { en: "An annotated product photograph", ru: "Фотография товара" },
  mimeType: "image/webp",
  file: "/file-storage/static/photo.webp",
};
const renderer = content.renderers.default;
const src =
  NEXT_PUBLIC_API_SERVICE_URL.replace(/\/$/, "") + "/public" + record.file;
const inputs = { language: "en", blocks: [], children: [], project: () => [] };

it.each([
  { language: "en", value: record.alt, alt: record.alt.en },
  { language: "ru", value: record.alt, alt: record.alt.ru },
  { language: "en", value: { ...record.alt, en: "" }, alt: "" },
  {
    language: "another-language",
    value: { [internationalization.defaultLanguage.code]: "Default text" },
    alt: "Default text",
  },
  { language: "en", value: { und: "Original text" }, alt: "Original text" },
  { language: "en", value: "Legacy text", alt: "Legacy text" },
  { language: "en", value: null, alt: "" },
  { language: "en", value: { fr: "Autre langue" }, alt: "" },
])(
  "renders public images in $language with alt $alt",
  ({ language, value, alt }) => {
    const data = { ...record, alt: value };
    expect(content.variants.default.visible(data)).toBe(true);
    expect(renderer({ ...inputs, language, data })).toEqual([
      { type: "image", src, alt },
    ]);
  },
);

it("uses a link for public files whose MIME type is not an image", () => {
  const data = {
    ...record,
    mimeType: "application/pdf",
    alt: { en: "PDF guide" },
  };
  expect(renderer({ ...inputs, data })).toEqual([
    { type: "link", href: src, text: "PDF guide" },
  ]);
  expect(
    renderer({ ...inputs, data: { ...data, title: { en: "Guide" } } }),
  ).toEqual([{ type: "link", href: src, text: "Guide" }]);
  expect(renderer({ ...inputs, data: { ...data, alt: { en: "" } } })).toEqual(
    [],
  );
});

it.each([
  { privateDigest: "private" },
  {
    adminTitle:
      "Ecommerce Module | Order 902e9171-cb3f-4f69-be91-13d351cee4ac | Receipt",
  },
  { file: "private:9a18b772-b6f8-4423-9ea1-a7a942426c2d" },
  { file: "/file-storage/../../private/photo.png" },
  { file: "/file-storage/%2e%2e/photo.png" },
  { file: "https://cdn.example.com/photo.png?signature=temporary" },
  { file: "https://user@cdn.example.com/photo.png" },
])("omits media when guest Markdown cannot publish %o", (override) => {
  const data = { ...record, ...override };
  expect(content.variants.default.visible(data)).toBe(false);
  expect(renderer({ ...inputs, data })).toEqual([]);
});
