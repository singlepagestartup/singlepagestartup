import {
  defineMarkdownModel,
  type IPageContentBlock,
} from "@sps/shared-frontend-api";
import {
  ContentDocument,
  createContentPolicy,
  defaultContentLimits,
} from "@sps/shared-frontend-api/markdown";
import { content as files } from "@sps/file-storage/models/file/frontend/markdown";
import { content as attachments } from "@sps/website-builder/relations/features-to-file-storage-module-files/frontend/markdown";
import { content as feature } from "../variants";

const featureId = "10000000-0000-4000-8000-000000000001";
const fileId = "10000000-0000-4000-8000-000000000002";
const placementId = "10000000-0000-4000-8000-000000000003";
const file = {
  id: fileId,
  variant: "default",
  mimeType: "image/webp",
  alt: { en: "" },
  file: "https://example.test/preview.webp",
};

it("delegates a saved selectable's actual attachment to the effective Startup preview renderer", async () => {
  const siteNote = {
    type: "paragraph",
    text: "Site preview",
  } satisfies IPageContentBlock;
  const policy = createContentPolicy({
    "website-builder": {
      models: {
        feature: defineMarkdownModel(feature, {
          renderers: {
            "preview-scroll": ({ children }) => [
              siteNote,
              ...children.flatMap(({ blocks }) => blocks),
            ],
          },
        }),
      },
      relations: {
        "features-to-file-storage-module-files": {
          ...attachments,
          api: {
            find: async () => [
              {
                id: placementId,
                variant: "default",
                featureId,
                fileStorageModuleFileId: fileId,
                orderIndex: 0,
              },
            ],
          },
        },
      },
    },
    "file-storage": {
      models: {
        file: {
          ...files,
          api: { find: async () => [file], findById: async () => file },
        },
      },
      relations: {},
    },
  });
  const document = new ContentDocument(
    policy,
    defaultContentLimits,
    "/en",
    "en",
  );

  await expect(
    document.blocks("website-builder/models/feature", {
      id: featureId,
      variant: "selectable",
      title: { en: "Project files" },
    }),
  ).resolves.toEqual({
    blocks: [
      { type: "heading", text: "Project files", level: 3 },
      siteNote,
      { type: "image", alt: "", src: file.file },
    ],
  });
});
