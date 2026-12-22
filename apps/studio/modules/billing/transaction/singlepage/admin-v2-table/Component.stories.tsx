import type { Meta, StoryObj } from "@storybook/react-vite";
import { Component as Transaction } from "../../index";
const meta = {
  id: "modules-billing-models-transaction-singlepage-admin-v2-table",
  title: "Modules/Billing/Transaction/Singlepage/admin-v2-table",
  component: Transaction,
  args: { variant: "admin-v2-table", empty: false },
  argTypes: { empty: { control: "boolean" } },
} satisfies Meta<
  Extract<
    React.ComponentProps<typeof Transaction>,
    { variant: "admin-v2-table" }
  >
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Empty: Story = { args: { empty: true } };
