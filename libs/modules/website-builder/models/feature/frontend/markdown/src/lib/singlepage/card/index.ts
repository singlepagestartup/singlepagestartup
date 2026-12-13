export { render } from "./Markdown";

const feature = {
  fields: { title: 3, paragraphs: ["subtitle", "description"] },
} as const;

export const policy = feature;
