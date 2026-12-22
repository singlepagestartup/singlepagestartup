import type { Meta, StoryObj } from "@storybook/react-vite";
import { Component as Wallet } from "../../index";
const meta = {
  id: "modules-billing-models-wallet-singlepage-admin-v2-table",
  title: "Modules/Billing/Wallet/Singlepage/admin-v2-table",
  component: Wallet,
  args: { variant: "admin-v2-table", empty: false },
  argTypes: { empty: { control: "boolean" } },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Wallet>, { variant: "admin-v2-table" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Empty: Story = { args: { empty: true } };
