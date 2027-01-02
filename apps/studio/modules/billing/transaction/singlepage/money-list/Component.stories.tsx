import { fn } from "storybook/test";
import { Component as Transaction } from "../..";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { initialWallets } from "../../../wallet/fixtures";
const entries = initialWallets(true, false)[0].history;
const meta = {
  id: "modules-billing-models-transaction-singlepage-money-list",
  title: "Modules/Billing/Transaction/Singlepage/Money/List",
  component: Transaction,
  args: {
    variant: "money-list",
    language: "en",
    records: entries,
    onOpen: fn(),
  },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Transaction>, { variant: "money-list" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Empty: Story = { args: { records: [] } };
