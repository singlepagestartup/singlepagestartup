import { fn } from "storybook/test";
import { Component as AttributeKey } from "../..";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { preview } from "../../../../ecommerce/store/shared/preview";
const meta = {
  id: "modules-ecommerce-models-attribute-key-singlepage-store-form",
  title: "Modules/Ecommerce/Attribute-Key/Singlepage/Store/Form",
  component: AttributeKey,
  args: {
    variant: "store-form",
    en: true,
    data: preview.data,
    onSave: fn(),
    onCancel: fn(),
  },
} satisfies Meta<
  Extract<React.ComponentProps<typeof AttributeKey>, { variant: "store-form" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Edit: Story = { args: { initial: preview.data.attributeKeys[0] } };
