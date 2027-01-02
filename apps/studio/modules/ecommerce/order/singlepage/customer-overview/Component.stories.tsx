import { Component as Order } from "../..";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { orders } from "../customer-list/fixture";
const meta = {
  id: "modules-ecommerce-models-order-singlepage-customer-overview",
  title: "Modules/Ecommerce/Order/Singlepage/Customer/Overview",
  component: Order,
  args: { variant: "customer-overview", order: orders[0] },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Order>, { variant: "customer-overview" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Historical: Story = { args: { order: orders[1] } };
