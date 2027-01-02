import { Component as Order } from "../..";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { preview } from "../../../../ecommerce/store/shared/preview";
const meta = {
  id: "modules-ecommerce-models-order-singlepage-store-list",
  title: "Modules/Ecommerce/Order/Singlepage/Store/List",
  component: Order,
  args: {
    variant: "store-list",
    data: preview.data,
    en: true,
    navigate: preview.navigate,
  },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Order>, { variant: "store-list" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Empty: Story = { args: { data: { ...preview.data, orders: [] } } };
