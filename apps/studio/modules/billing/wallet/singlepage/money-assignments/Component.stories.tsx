import { fn } from "storybook/test";
import { Component as Wallet } from "../..";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { initialWallets } from "../../fixtures";

const company = initialWallets(true, true);
const meta = {
  id: "modules-billing-models-wallet-singlepage-money-assignments",
  title: "Modules/Billing/Wallet/Singlepage/Money/Assignments",
  component: Wallet,
  args: {
    variant: "money-assignments",
    language: "en",
    wallet: company[0],
    update: fn(),
  },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Wallet>, { variant: "money-assignments" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
