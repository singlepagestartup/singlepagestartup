import { fn } from "storybook/test";
import { Component as Wallet } from "../..";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { initialWallets } from "../../fixtures";
const wallets = initialWallets(true, false);

const meta = {
  id: "modules-billing-models-wallet-singlepage-money-settings",
  title: "Modules/Billing/Wallet/Singlepage/Money/Settings",
  component: Wallet,
  args: {
    variant: "money-settings",
    language: "en",
    wallet: wallets[0],
    onSave: fn(),
    onClose: fn(),
  },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Wallet>, { variant: "money-settings" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Create: Story = { args: { wallet: undefined } };
