import { fn } from "storybook/test";
import { Component as Currency } from "../..";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { initialWallets } from "../../../wallet/fixtures";
const meta = {
  id: "modules-billing-models-currency-singlepage-money-balance",
  title: "Modules/Billing/Currency/Singlepage/Money/Balance",
  component: Currency,
  args: {
    variant: "money-balance",
    balance: initialWallets(true, false)[0].balances[0],
    language: "en",
    selected: true,
    onChange: fn(),
  },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Currency>, { variant: "money-balance" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
