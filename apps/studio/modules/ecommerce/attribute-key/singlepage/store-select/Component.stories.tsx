import { fn } from "storybook/test";
import { Component as AttributeKey } from "../..";
import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { preview } from "../../../../ecommerce/store/shared/preview";
const meta = {
  id: "modules-ecommerce-models-attribute-key-singlepage-store-select",
  title: "Modules/Ecommerce/Attribute-Key/Singlepage/Store/Select",
  component: AttributeKey,
  args: {
    variant: "store-select",
    en: true,
    items: preview.data.attributeKeys,
    onChange: fn(),
    value: preview.data.attributeKeys[0].id,
  },
  render: function Example(args) {
    const [value, setValue] = useState(args.value);
    return <AttributeKey {...args} value={value} onChange={setValue} />;
  },
} satisfies Meta<
  Extract<
    React.ComponentProps<typeof AttributeKey>,
    { variant: "store-select" }
  >
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
