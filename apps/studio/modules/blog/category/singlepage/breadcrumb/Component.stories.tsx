import { Component as Category } from "../..";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { frameworkCategoryPreviews } from "../card/Component";
const category = frameworkCategoryPreviews[0];
const meta = {
  id: "modules-blog-models-category-singlepage-breadcrumb",
  title: "Modules/Blog/Category/Singlepage/Breadcrumb",
  component: Category,
  args: {
    variant: "breadcrumb",
    id: category.id,
    title: category.title,
    href: category.href,
    target: category.target,
  },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Category>, { variant: "breadcrumb" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
