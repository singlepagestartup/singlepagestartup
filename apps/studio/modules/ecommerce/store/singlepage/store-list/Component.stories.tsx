import { fn } from "storybook/test";
import { Component as Store } from "../..";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { preview } from "../../../../ecommerce/store/shared/preview";
const meta = {
  id: "modules-ecommerce-models-store-singlepage-store-list",
  title: "Modules/Ecommerce/Store/Singlepage/Store/List",
  component: Store,
  args: {
    variant: "store-list",
    en: true,
    list: preview.companies,
    onSelect: fn(),
  },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Store>, { variant: "store-list" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Empty: Story = { args: { list: [] } };
