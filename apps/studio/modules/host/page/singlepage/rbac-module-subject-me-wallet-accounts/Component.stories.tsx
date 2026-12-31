import { workspaceParameters } from "../shared/workspaceStory";
import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ComponentProps } from "react";
import { Component as Page } from "../..";

const meta = {
  id: "modules-host-models-page-singlepage-rbac-module-subject-me-wallet-accounts",
  title: "Modules/Host/Page/Singlepage/rbac-module-subject-me-wallet-accounts",
  component: Page,
  tags: ["autodocs"],
  argTypes: {
    storeId: { control: false },
    role: {
      control: "select",
      options: ["owner", "manager", "finance", "employee", "revoked"],
    },
  },
  parameters: workspaceParameters("rbac-module-subject-me-wallet-accounts"),
  args: { variant: "rbac-module-subject-me-wallet-accounts" },
} satisfies Meta<
  Extract<
    ComponentProps<typeof Page>,
    { variant: "rbac-module-subject-me-wallet-accounts" }
  >
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const English: Story = { args: { language: "en" } };
export const Empty: Story = { args: { empty: true } };
export const Loading: Story = { args: { state: "loading" } };
export const Error: Story = { args: { state: "error" } };
export const LongValues: Story = { args: { longValues: true } };

export const Balance: Story = { args: { view: "balance" } };
export const NoBank: Story = { args: { view: "no-bank" } };
export const Transactions: Story = { args: { view: "transactions" } };
export const Transaction: Story = { args: { view: "transaction" } };
export const Settings: Story = { args: { view: "settings" } };
export const Transfer: Story = { args: { view: "transfer" } };
export const Exchange: Story = { args: { view: "exchange" } };
export const Company: Story = { args: { company: true } };
export const CompanyBalance: Story = {
  args: { company: true, view: "balance" },
};
export const CompanyTransactions: Story = {
  args: { company: true, view: "transactions" },
};
export const CompanyTransaction: Story = {
  args: { company: true, view: "transaction" },
};
export const CompanySettings: Story = {
  args: { company: true, view: "settings" },
};
export const CompanyTransfer: Story = {
  args: { company: true, view: "transfer" },
};
