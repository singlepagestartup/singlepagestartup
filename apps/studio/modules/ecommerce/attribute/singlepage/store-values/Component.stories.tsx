import { Component as Attribute } from "../..";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { preview } from "../../../../ecommerce/store/shared/preview";
import { fn } from "storybook/test";
const meta = {
  id: "modules-ecommerce-models-attribute-singlepage-store-values",
  title: "Modules/Ecommerce/Attribute/Singlepage/Store/Values",
  component: Attribute,
  args: {
    variant: "store-values",
    items: preview.data.attributes.filter(
      (a) => a.keyId === preview.data.attributeKeys[0].id,
    ),
    en: true,
    onSelect: fn(),
  },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Attribute>, { variant: "store-values" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
