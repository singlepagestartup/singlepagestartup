import { fn } from "storybook/test";
import { Component as Article } from "../..";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { articles } from "./fixtures";
const meta = {
  id: "modules-blog-models-article-singlepage-publication-list",
  title: "Modules/Blog/Article/Singlepage/Publication/List",
  component: Article,
  args: {
    variant: "publication-list",
    language: "en",
    items: articles,
    loading: false,
    onSelect: fn(),
  },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Article>, { variant: "publication-list" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Empty: Story = { args: { items: [] } };
export const Loading: Story = { args: { loading: true } };
