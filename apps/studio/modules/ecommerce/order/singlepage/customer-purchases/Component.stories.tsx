import { Component as Order } from "../..";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { orders } from "../customer-list/fixture";
const meta = {
  id: "modules-ecommerce-models-order-singlepage-customer-purchases",
  title: "Modules/Ecommerce/Order/Singlepage/Customer/Purchases",
  component: Order,
  args: {
    variant: "customer-purchases",
    orders,
    orderHrefs: Object.fromEntries(
      orders.map((order, index) => [
        order.id,
        "/iframe.html?id=modules-ecommerce-models-order-singlepage-customer-overview--" +
          (index === 0 ? "default" : "historical"),
      ]),
    ),
  },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Order>, { variant: "customer-purchases" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Empty: Story = { args: { orders: [] } };
