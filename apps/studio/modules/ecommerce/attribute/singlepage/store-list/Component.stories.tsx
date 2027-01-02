import { fn } from "storybook/test";
import { Component as Attribute } from "../..";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { preview } from "../../../../ecommerce/store/shared/preview";
const meta = {
  id: "modules-ecommerce-models-attribute-singlepage-store-list",
  title: "Modules/Ecommerce/Attribute/Singlepage/Store/List",
  component: Attribute,
  args: {
    variant: "store-list",
    items: preview.data.attributes,
    keys: preview.data.attributeKeys,
    en: true,
    onCreate: fn(),
    onSelect: fn(),
  },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Attribute>, { variant: "store-list" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Empty: Story = {
  args: { items: [] },
};
