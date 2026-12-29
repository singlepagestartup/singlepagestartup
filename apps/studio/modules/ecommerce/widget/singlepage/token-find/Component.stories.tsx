import type { Meta, StoryObj } from "@storybook/react";
import { Component as Widget } from "../..";

const meta = {
  id: "modules-ecommerce-models-widget-singlepage-token-find",
  title: "Modules/Ecommerce/Widget/Singlepage/token-find",
  component: Widget,
  parameters: { layout: "fullscreen" },
  args: {
    variant: "token-find",
    walletHref: "/rbac/subjects/billing-module/wallets",
    linkTarget: "_top",
  },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Widget>, { variant: "token-find" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
