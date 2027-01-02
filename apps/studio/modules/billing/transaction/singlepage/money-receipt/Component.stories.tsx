import { Component as Transaction } from "../..";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { initialWallets } from "../../../wallet/fixtures";
const entries = initialWallets(true, false)[0].history;
const meta = {
  id: "modules-billing-models-transaction-singlepage-money-receipt",
  title: "Modules/Billing/Transaction/Singlepage/Money/Receipt",
  component: Transaction,
  args: { variant: "money-receipt", language: "en", receipt: entries[0] },
} satisfies Meta<
  Extract<
    React.ComponentProps<typeof Transaction>,
    { variant: "money-receipt" }
  >
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
