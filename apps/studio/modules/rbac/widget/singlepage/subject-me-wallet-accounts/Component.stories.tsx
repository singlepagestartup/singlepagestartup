import type { Meta, StoryObj } from "@storybook/react";
import type { ComponentProps } from "react";
import { Component as Widget } from "../..";
const meta = {
  title: "Modules/RBAC/Widget/Singlepage/Subject/Me/Billing/Wallet/Accounts",
  id: "modules-rbac-models-widget-singlepage-subject-me-wallet-accounts",
  component: Widget,
  args: { variant: "subject-me-wallet-accounts" },
  parameters: { layout: "fullscreen" },
} satisfies Meta<
  Extract<
    ComponentProps<typeof Widget>,
    { variant: "subject-me-wallet-accounts" }
  >
>;

export default meta;
export const Default: StoryObj<typeof meta> = { name: "Account overview" };

export const BidOnly: StoryObj<typeof meta> = {
  name: "Bank buys USD only",
  args: { scenario: "bid-only" },
};
export const LostResponse: StoryObj<typeof meta> = {
  args: { scenario: "lost-response" },
};

export const FirstOwner: StoryObj<typeof meta> = {
  name: "Store account · Anna K.",
  args: { scenario: "first-owner" },
};

export const SecondOwner: StoryObj<typeof meta> = {
  name: "Store account · Boris K.",
  args: { scenario: "second-owner" },
};

export const AccessRevoked: StoryObj<typeof meta> = {
  args: { scenario: "access-revoked" },
};

export const AccessDenied: StoryObj<typeof meta> = {
  args: { scenario: "access-denied" },
};

export const HistoryOnly: StoryObj<typeof meta> = {
  args: { scenario: "history-only" },
};
export const List: StoryObj<typeof meta> = { args: { view: "list" } };
export const Funded: StoryObj<typeof meta> = {
  args: { funded: true, view: "list" },
};
export const Empty: StoryObj<typeof meta> = { args: { empty: true } };
export const English: StoryObj<typeof meta> = { args: { language: "en" } };

export const NoBank: StoryObj<typeof meta> = {
  name: "Reserve account without a bank",
  args: { funded: true, view: "no-bank" },
};
