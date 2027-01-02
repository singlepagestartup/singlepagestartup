import { Component as Article } from "../..";
import type { Meta, StoryObj } from "@storybook/react-vite";

const meta = {
  id: "modules-blog-models-article-singlepage-publication-editor",
  title: "Modules/Blog/Article/Singlepage/Publication/Editor",
  component: Article,
  args: { variant: "publication-editor", language: "en" },
  parameters: { layout: "fullscreen" },
} satisfies Meta<
  Extract<
    React.ComponentProps<typeof Article>,
    { variant: "publication-editor" }
  >
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Empty: Story = { args: { empty: true } };
