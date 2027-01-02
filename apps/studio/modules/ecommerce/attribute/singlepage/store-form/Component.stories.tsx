import { fn } from "storybook/test";
import { Component as Attribute } from "../..";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { preview } from "../../../../ecommerce/store/shared/preview";
const meta = {
  id: "modules-ecommerce-models-attribute-singlepage-store-form",
  title: "Modules/Ecommerce/Attribute/Singlepage/Store/Form",
  component: Attribute,
  args: {
    variant: "store-form",
    en: true,
    data: preview.data,
    onSave: fn(),
    onCancel: fn(),
  },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Attribute>, { variant: "store-form" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Edit: Story = { args: { initial: preview.data.attributes[0] } };
