import type { Meta, StoryObj } from "@storybook/react-vite";
import { Component as Model } from "../..";
import { frameworkArticlePreviews } from "../../../article";
const meta = {
  id: "modules-blog-models-widget-singlepage-article-find-grid",
  title: "Modules/Blog/Widget/Singlepage/Article/Find/Grid",
  component: Model,
  parameters: { layout: "fullscreen" },
  args: {
    variant: "article-find-grid",
    id: "article-grid",
    eyebrow: "Engineering",
    title: "Framework guides",
    cardLayout: "module",
    articles: frameworkArticlePreviews.slice(0, 4),
  },
  argTypes: {
    cardLayout: { control: "select", options: ["module", "guide"] },
  },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Model>, { variant: "article-find-grid" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
