import { Component as PaymentIntent } from "../..";
import type { Meta, StoryObj } from "@storybook/react-vite";

const meta = {
  id: "modules-billing-models-payment-intent-singlepage-order-record",
  title: "Modules/Billing/Payment-Intent/Singlepage/Order/Record",
  component: PaymentIntent,
  args: {
    variant: "order-record",
    en: true,
    id: "intent-514",
    status: "Succeeded",
    rows: [
      ["Order", "№ЗК-514"],
      ["Amount", "15,700 RUB"],
    ],
  },
} satisfies Meta<
  Extract<
    React.ComponentProps<typeof PaymentIntent>,
    { variant: "order-record" }
  >
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
