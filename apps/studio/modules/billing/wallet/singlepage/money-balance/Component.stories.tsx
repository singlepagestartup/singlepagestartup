import { fn } from "storybook/test";
import { Component as Wallet } from "../..";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { initialWallets } from "../../fixtures";
import { useState } from "react";

const company = initialWallets(true, true);
const meta = {
  id: "modules-billing-models-wallet-singlepage-money-balance",
  title: "Modules/Billing/Wallet/Singlepage/Money/Balance",
  component: Wallet,
  args: {
    variant: "money-balance",
    wallet: company[0],
    active: company[0].balances[0],
    store: true,
    language: "en",
    bank: "Bank A",
    onTransfer: fn(),
    onSettings: fn(),
    onCurrency: fn(),
  },
  render: function Example(args) {
    const [active, setActive] = useState(args.active);
    return (
      <Wallet
        {...args}
        active={active}
        onCurrency={(code) =>
          setActive(args.wallet.balances.find((b) => b.code === code) ?? active)
        }
      />
    );
  },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Wallet>, { variant: "money-balance" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
