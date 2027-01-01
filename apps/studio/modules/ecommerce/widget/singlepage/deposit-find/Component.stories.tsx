import type { Meta, StoryObj } from "@storybook/react";
import { Component as Widget } from "../..";

const meta = {
  id: "modules-ecommerce-models-widget-singlepage-deposit-find",
  title: "Modules/Ecommerce/Widget/Singlepage/Deposit/Find",
  component: Widget,
  parameters: { layout: "fullscreen" },
  args: {
    language: "en",
    variant: "deposit-find",
    walletHref: "/rbac/subjects/billing-module/wallets",
    linkTarget: "_top",
  },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Widget>, { variant: "deposit-find" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const NoAccount: Story = { args: { unavailable: true } };
export const Empty: Story = { args: { empty: true } };
