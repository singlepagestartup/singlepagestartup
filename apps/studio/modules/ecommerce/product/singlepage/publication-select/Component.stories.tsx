import { Component as Product } from "../..";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { useState } from "react";
import { accessProducts } from "../../shared/access";
import type { IComponentProps } from "./interface";
const meta = {
  id: "modules-ecommerce-models-product-singlepage-publication-select",
  title: "Modules/Ecommerce/Product/Singlepage/Publication/Select",
  component: Product,
  args: {
    variant: "publication-select",
    language: "en",
    products: accessProducts("en", []),
    selected: [],
    onChange: fn(),
  },
  render: function Example(args) {
    const [selected, setSelected] = useState<IComponentProps["selected"]>(
      args.selected,
    );
    return (
      <Product
        {...args}
        selected={selected}
        onChange={(v) => {
          setSelected(v);
          args.onChange(v);
        }}
      />
    );
  },
} satisfies Meta<
  Extract<
    React.ComponentProps<typeof Product>,
    { variant: "publication-select" }
  >
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
