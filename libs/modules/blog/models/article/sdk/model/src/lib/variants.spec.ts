import { renderMarkdownHidden } from "@sps/shared-frontend-api";
import {
  privateContentArticleVariant,
  privatePublicationArticleVariant,
  variants as articleVariants,
} from "@sps/blog/models/article/sdk/model";
import {
  publicationInlineImagePlacementVariant,
  variants as articleFileVariants,
} from "@sps/blog/relations/articles-to-file-storage-module-files/sdk/model";
import { content as articleContent } from "@sps/blog/models/article/frontend/markdown";
import { content as articleFileContent } from "@sps/blog/relations/articles-to-file-storage-module-files/frontend/markdown";

jest.mock("./variants/startup", () => ({
  ...jest.requireActual("./variants/singlepage"),
  variants: ["default", "project-article", "hidden"],
}));

jest.mock(
  "@sps/blog/relations/articles-to-file-storage-module-files/sdk/model/src/lib/variants/startup",
  () => ({
    ...jest.requireActual(
      "@sps/blog/relations/articles-to-file-storage-module-files/sdk/model/src/lib/variants/singlepage",
    ),
    variants: ["private", "default", "project-file", "hidden"],
  }),
);

it("exposes the effective Startup editor lists without redefining saved private content or image placement keys", () => {
  expect(articleVariants).toEqual(["default", "project-article", "hidden"]);
  expect(articleFileVariants).toEqual([
    "private",
    "default",
    "project-file",
    "hidden",
  ]);
  expect(privateContentArticleVariant).toBe(
    "overview-with-private-content-default",
  );
  expect(privatePublicationArticleVariant).toBe(
    "publication-with-private-content",
  );
  expect(publicationInlineImagePlacementVariant).toBe("inline-image");
});

it("keeps protected article variants and inline placements out of public Markdown after a Startup list change", () => {
  for (const key of [
    privateContentArticleVariant,
    privatePublicationArticleVariant,
  ]) {
    expect(articleContent.variants[key]).toBeUndefined();
    expect(articleContent.renderers?.[key]).toBe(renderMarkdownHidden);
  }
  expect(
    articleFileContent.variants[publicationInlineImagePlacementVariant],
  ).toBeUndefined();
  expect(
    articleFileContent.renderers?.[publicationInlineImagePlacementVariant],
  ).toBe(renderMarkdownHidden);
  expect(articleContent.variants["project-article"]).toBeUndefined();
  expect(articleFileContent.variants["project-file"]).toBeUndefined();
  expect(articleContent.variants.default).toBeDefined();
  expect(articleFileContent.variants.default).toBeDefined();
});
