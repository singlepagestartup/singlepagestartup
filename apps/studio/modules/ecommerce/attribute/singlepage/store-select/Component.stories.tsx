import { fn } from "storybook/test";
import { Component as Attribute } from "../..";
import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { preview } from "../../../../ecommerce/store/shared/preview";
const meta = {
  id: "modules-ecommerce-models-attribute-singlepage-store-select",
  title: "Modules/Ecommerce/Attribute/Singlepage/Store/Select",
  component: Attribute,
  args: {
    variant: "store-select",
    en: true,
    items: preview.data.attributes,
    onChange: fn(),
    keys: preview.data.attributeKeys,
    onCreate: fn(),
    value: [preview.data.attributes[0].id],
  },
  render: function Example(args) {
    const [value, setValue] = useState(args.value);
    return <Attribute {...args} value={value} onChange={setValue} />;
  },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Attribute>, { variant: "store-select" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
