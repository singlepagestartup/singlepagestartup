import { Component as Currency } from "../..";
import type { Meta, StoryObj } from "@storybook/react-vite";

const meta = {
  id: "modules-billing-models-currency-singlepage-money-label",
  title: "Modules/Billing/Currency/Singlepage/Money/Label",
  component: Currency,
  args: { variant: "money-label", code: "RUB", label: "RUB · Russian ruble" },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Currency>, { variant: "money-label" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
