import { Component as Wallet } from "../..";
import type { Meta, StoryObj } from "@storybook/react-vite";
const meta = {
  id: "modules-billing-models-wallet-singlepage-employee-payout",
  title: "Modules/Billing/Wallet/Singlepage/Employee/Payout",
  component: Wallet,
  args: {
    variant: "employee-payout",
    id: "00000000-0000-4000-8000-000000006182",
    language: "en",
    hasFundingBank: true,
  },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Wallet>, { variant: "employee-payout" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const AwaitingFunding: Story = { args: { hasFundingBank: false } };
