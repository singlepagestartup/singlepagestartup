import { fn } from "storybook/test";
import { Component as Wallet } from "../..";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { initialWallets } from "../../fixtures";

const company = initialWallets(true, true);
const meta = {
  id: "modules-billing-models-wallet-singlepage-money-create-revenue",
  title: "Modules/Billing/Wallet/Singlepage/Money/Create/Revenue",
  component: Wallet,
  args: {
    variant: "money-create-revenue",
    language: "en",
    wallets: company,
    onCreate: fn(),
  },
} satisfies Meta<
  Extract<
    React.ComponentProps<typeof Wallet>,
    { variant: "money-create-revenue" }
  >
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
