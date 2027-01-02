import { fn } from "storybook/test";
import { Component as Category } from "../..";
import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { preview } from "../../../../ecommerce/store/shared/preview";
const meta = {
  id: "modules-ecommerce-models-category-singlepage-store-select",
  title: "Modules/Ecommerce/Category/Singlepage/Store/Select",
  component: Category,
  args: {
    variant: "store-select",
    en: true,
    items: preview.data.categories,
    onChange: fn(),
    onCreate: fn(),
    value: [preview.data.categories[0].id],
  },
  render: function Example(args) {
    const [value, setValue] = useState(args.value);
    return <Category {...args} value={value} onChange={setValue} />;
  },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Category>, { variant: "store-select" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
