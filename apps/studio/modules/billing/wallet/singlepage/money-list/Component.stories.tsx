import { fn } from "storybook/test";
import { Component as Wallet } from "../..";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { initialWallets } from "../../fixtures";
const wallets = initialWallets(true, false);
const company = initialWallets(true, true);
const meta = {
  id: "modules-billing-models-wallet-singlepage-money-list",
  title: "Modules/Billing/Wallet/Singlepage/Money/List",
  component: Wallet,
  args: {
    variant: "money-list",
    language: "en",
    wallets,
    personal: true,
    onSelect: fn(),
  },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Wallet>, { variant: "money-list" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Empty: Story = { args: { wallets: [] } };
export const Company: Story = { args: { wallets: company, personal: false } };
