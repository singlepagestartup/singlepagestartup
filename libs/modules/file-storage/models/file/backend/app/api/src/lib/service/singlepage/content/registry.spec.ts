import type { IContentReadContext } from "@sps/shared-backend-api";
import { NEXT_PUBLIC_API_SERVICE_URL } from "@sps/shared-utils";
import { content } from "./registry";

const record = {
  id: "media",
  variant: "default",
  alt: "An annotated product photograph",
  file: "/file-storage/static/photo.webp",
};
const media = content.variants.default;

it("publishes the explicitly public media location with its meaningful alt text", () => {
  const context = {
    pathname: "/products",
    language: "en",
    routeRecord: () => undefined,
    find: async () => [],
  } satisfies IContentReadContext;
  expect(media.visible(record)).toBe(true);
  expect(media.project(context, record)).toEqual({
    mediaUrl:
      NEXT_PUBLIC_API_SERVICE_URL.replace(/\/$/, "") + "/public" + record.file,
  });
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
  { alt: "" },
])("omits media when guest Markdown cannot publish %o", (override) => {
  expect(media.visible({ ...record, ...override })).toBe(false);
});
