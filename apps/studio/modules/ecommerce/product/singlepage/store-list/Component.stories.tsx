import { Component as Product } from "../..";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { preview } from "../../../../ecommerce/store/shared/preview";
const meta = {
  id: "modules-ecommerce-models-product-singlepage-store-list",
  title: "Modules/Ecommerce/Product/Singlepage/Store/List",
  component: Product,
  args: {
    variant: "store-list",
    en: true,
    items: preview.data.products,
    navigate: preview.navigate,
  },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Product>, { variant: "store-list" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Empty: Story = { args: { items: [] } };
