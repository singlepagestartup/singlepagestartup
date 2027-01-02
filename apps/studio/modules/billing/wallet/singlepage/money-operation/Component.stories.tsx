import { Component as Wallet } from "../..";
import type { Meta, StoryObj } from "@storybook/react-vite";

const meta = {
  id: "modules-billing-models-wallet-singlepage-money-operation",
  title: "Modules/Billing/Wallet/Singlepage/Money/Operation",
  component: Wallet,
  args: {
    variant: "money-operation",
    language: "en",
    currency: "RUB",
    kind: "transfer",
    available: "126480.50",
  },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Wallet>, { variant: "money-operation" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Exchange: Story = { args: { kind: "exchange" } };
