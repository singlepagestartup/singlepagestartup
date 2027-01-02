import { Component as Product } from "../..";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { preview } from "../../../../ecommerce/store/shared/preview";
const meta = {
  id: "modules-ecommerce-models-product-singlepage-store-form",
  title: "Modules/Ecommerce/Product/Singlepage/Store/Form",
  component: Product,
  args: { variant: "store-form", ...preview },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Product>, { variant: "store-form" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Edit: Story = { args: { original: preview.data.products[0] } };
