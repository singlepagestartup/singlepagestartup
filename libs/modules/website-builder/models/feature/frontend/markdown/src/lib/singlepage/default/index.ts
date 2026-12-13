export { render } from "./Markdown";

const descriptionSection = {
  fields: { title: 3, paragraphs: ["description"] },
} as const;

export const policy = descriptionSection;
