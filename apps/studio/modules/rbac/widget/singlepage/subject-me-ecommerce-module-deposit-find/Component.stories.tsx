import type { Meta, StoryObj } from "@storybook/react-vite";
import { Component as Widget } from "../..";

const meta = {
  id: "modules-rbac-models-widget-singlepage-subject-me-ecommerce-module-deposit-find",
  title: "Modules/RBAC/Widget/Singlepage/Subject/Me/Ecommerce/Deposit/Find",
  component: Widget,
  args: { language: "en", variant: "subject-me-ecommerce-module-deposit-find" },
  parameters: { layout: "fullscreen" },
} satisfies Meta<
  Extract<
    React.ComponentProps<typeof Widget>,
    { variant: "subject-me-ecommerce-module-deposit-find" }
  >
>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const NoAccount: Story = { args: { unavailable: true } };
export const Empty: Story = { args: { empty: true } };
