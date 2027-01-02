import { fn } from "storybook/test";
import { Component as AttributeKey } from "../..";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { preview } from "../../../../ecommerce/store/shared/preview";
const meta = {
  id: "modules-ecommerce-models-attribute-key-singlepage-store-list",
  title: "Modules/Ecommerce/Attribute-Key/Singlepage/Store/List",
  component: AttributeKey,
  args: {
    variant: "store-list",
    items: preview.data.attributeKeys,
    en: true,
    onCreate: fn(),
    onSelect: fn(),
  },
} satisfies Meta<
  Extract<React.ComponentProps<typeof AttributeKey>, { variant: "store-list" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Empty: Story = {
  args: { items: [] },
};
