import { Component as Order } from "../..";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { orders } from "../customer-list/fixture";
const meta = {
  id: "modules-ecommerce-models-order-singlepage-customer-list",
  title: "Modules/Ecommerce/Order/Singlepage/Customer/List",
  component: Order,
  args: {
    variant: "customer-list",
    orders,
    detailHrefs: Object.fromEntries(
      orders.map((order, index) => [
        order.id,
        "/iframe.html?id=modules-ecommerce-models-order-singlepage-customer-overview--" +
          (index === 0 ? "default" : "historical"),
      ]),
    ),
  },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Order>, { variant: "customer-list" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Empty: Story = { args: { orders: [] } };
