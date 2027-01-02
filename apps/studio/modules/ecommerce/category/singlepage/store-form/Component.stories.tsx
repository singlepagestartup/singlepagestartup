import { fn } from "storybook/test";
import { Component as Category } from "../..";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { preview } from "../../../../ecommerce/store/shared/preview";
const meta = {
  id: "modules-ecommerce-models-category-singlepage-store-form",
  title: "Modules/Ecommerce/Category/Singlepage/Store/Form",
  component: Category,
  args: {
    variant: "store-form",
    en: true,
    data: preview.data,
    onSave: fn(),
    onCancel: fn(),
    offers: preview.data.products,
  },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Category>, { variant: "store-form" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Edit: Story = { args: { initial: preview.data.categories[0] } };
