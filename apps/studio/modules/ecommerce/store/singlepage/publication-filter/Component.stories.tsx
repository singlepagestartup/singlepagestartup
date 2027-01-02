import { Component as Store } from "../..";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { useState } from "react";
import { stores } from "../../shared/publication";
const meta = {
  id: "modules-ecommerce-models-store-singlepage-publication-filter",
  title: "Modules/Ecommerce/Store/Singlepage/Publication/Filter",
  component: Store,
  args: {
    variant: "publication-filter",
    language: "en",
    stores,
    value: "all",
    onChange: fn(),
  },
  render: function Example(args) {
    const [value, setValue] = useState(args.value);
    return (
      <Store
        {...args}
        value={value}
        onChange={(v) => {
          setValue(v);
          args.onChange(v);
        }}
      />
    );
  },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Store>, { variant: "publication-filter" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
