import { Component as Invoice } from "../..";
import type { Meta, StoryObj } from "@storybook/react-vite";

const meta = {
  id: "modules-billing-models-invoice-singlepage-order-record",
  title: "Modules/Billing/Invoice/Singlepage/Order/Record",
  component: Invoice,
  args: {
    variant: "order-record",
    en: true,
    id: "invoice-514",
    status: "Paid",
    rows: [
      ["Order", "№ЗК-514"],
      ["Amount", "15,700 RUB"],
    ],
  },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Invoice>, { variant: "order-record" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
