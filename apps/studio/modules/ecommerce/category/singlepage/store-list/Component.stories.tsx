import { fn } from "storybook/test";
import { Component as Category } from "../..";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { preview } from "../../../../ecommerce/store/shared/preview";
const meta = {
  id: "modules-ecommerce-models-category-singlepage-store-list",
  title: "Modules/Ecommerce/Category/Singlepage/Store/List",
  component: Category,
  args: {
    variant: "store-list",
    items: preview.data.categories,
    offers: preview.data.products,
    en: true,
    onCreate: fn(),
    onSelect: fn(),
  },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Category>, { variant: "store-list" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Empty: Story = {
  args: { items: [] },
};
