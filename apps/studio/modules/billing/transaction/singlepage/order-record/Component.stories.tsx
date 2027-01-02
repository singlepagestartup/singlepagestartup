import { Component as Transaction } from "../..";
import type { Meta, StoryObj } from "@storybook/react-vite";

const meta = {
  id: "modules-billing-models-transaction-singlepage-order-record",
  title: "Modules/Billing/Transaction/Singlepage/Order/Record",
  component: Transaction,
  args: {
    variant: "order-record",
    en: true,
    id: "transaction-514",
    status: "Posted",
    rows: [
      ["Order", "№ЗК-514"],
      ["Amount", "15,700 RUB"],
    ],
  },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Transaction>, { variant: "order-record" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
