import type { Meta, StoryObj } from "@storybook/react-vite";
import { Component as Wallet } from "../..";

const meta = {
  id: "modules-billing-models-wallet-singlepage-deposit-option",
  title: "Modules/Billing/Wallet/Singlepage/Deposit/Account option",
  component: Wallet,
  parameters: { layout: "padded" },
  decorators: [
    (Story) => (
      <div className="@container/inputs mx-auto max-w-xs">
        <Story />
      </div>
    ),
  ],
  args: {
    variant: "deposit-option",
    wallet: { id: "4821", title: "Personal account" },
    name: "receiver",
    balance: "126,480.50 ₽",
  },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Wallet>, { variant: "deposit-option" }>
>;
export default meta;
export const Default: StoryObj<typeof meta> = {};
