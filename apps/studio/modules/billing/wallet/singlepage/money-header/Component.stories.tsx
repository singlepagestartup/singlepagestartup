import { fn } from "storybook/test";
import { Component as Wallet } from "../..";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { initialWallets } from "../../fixtures";
const wallets = initialWallets(true, false);

const meta = {
  id: "modules-billing-models-wallet-singlepage-money-header",
  title: "Modules/Billing/Wallet/Singlepage/Money/Header",
  component: Wallet,
  args: {
    variant: "money-header",
    language: "en",
    wallet: wallets[0],
    balance: wallets[0].balances[0],
    bank: "Bank A",
    onBack: fn(),
  },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Wallet>, { variant: "money-header" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
