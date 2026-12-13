import type {
  IContentRenderChild,
  IPageContentBlock,
} from "@sps/shared-frontend-api";
import { render } from "./Markdown";

const heading = {
  type: "heading",
  level: 1,
  text: "Create a project",
} as const;
const subtitle = { type: "paragraph", text: "Product studio" } as const;
const description = {
  type: "paragraph",
  text: "Build a working site",
} as const;
const action = {
  type: "link",
  text: "Open the catalogue",
  href: "/en/framework/services",
} as const;
const image = {
  type: "image",
  src: "https://example.test/hero.webp",
  alt: "",
} as const;
const feature = { type: "paragraph", text: "Continue here" } as const;

function child(
  id: string,
  relation: string,
  block: IPageContentBlock,
): IContentRenderChild {
  return {
    id,
    source: id,
    relation: "website-builder/relations/" + relation,
    blocks: [block],
  };
}

it("renders Hero copy and buttons before its picture and feature columns", () => {
  const children = [
    child("feature", "widgets-to-features", feature),
    child("file", "widgets-to-file-storage-module-files", image),
    child("buttons", "widgets-to-buttons-arrays", action),
  ];
  expect(
    render({
      data: { id: "hero", variant: "content-hero" },
      language: "en",
      children,
      blocks: [],
      project: ({ title }) => (title ? [heading, description] : [subtitle]),
    }),
  ).toEqual([subtitle, heading, description, action, image, feature]);
});
