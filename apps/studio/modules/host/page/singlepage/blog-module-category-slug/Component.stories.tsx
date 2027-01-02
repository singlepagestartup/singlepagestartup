import type { Meta, StoryObj } from "@storybook/react-vite";
import { Component as Model } from "../..";
import { frameworkCategoryPreviews } from "../../../../blog/category";

const meta = {
  id: "modules-host-models-page-singlepage-blog-module-category-slug",
  title: "Modules/Host/Page/Singlepage/Blog/Category/Overview",
  component: Model,
  parameters: { layout: "fullscreen" },
  args: { categorySlug: "frontend", variant: "blog-module-category-slug" },
  argTypes: {
    categorySlug: {
      control: "select",
      options: frameworkCategoryPreviews.map((item) => item.slug),
    },
  },
} satisfies Meta<
  Extract<
    React.ComponentProps<typeof Model>,
    { variant: "blog-module-category-slug" }
  >
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
