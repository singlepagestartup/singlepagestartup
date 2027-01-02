import { Component as Product } from "../..";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { preview } from "../../../../ecommerce/store/shared/preview";
const meta = {
  id: "modules-ecommerce-models-product-singlepage-store-overview",
  title: "Modules/Ecommerce/Product/Singlepage/Store/Overview",
  component: Product,
  args: {
    variant: "store-overview",
    ...preview,
    item: preview.data.products[0],
  },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Product>, { variant: "store-overview" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
