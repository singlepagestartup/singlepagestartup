import { fn } from "storybook/test";
import { Component as Attribute } from "../..";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { preview } from "../../../../ecommerce/store/shared/preview";
const meta = {
  id: "modules-ecommerce-models-attribute-singlepage-store-overview",
  title: "Modules/Ecommerce/Attribute/Singlepage/Store/Overview",
  component: Attribute,
  args: {
    variant: "store-overview",
    en: true,
    item: preview.data.attributes[0],
    onEdit: fn(),
    attributeKey: preview.data.attributeKeys[0],
  },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Attribute>, { variant: "store-overview" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
