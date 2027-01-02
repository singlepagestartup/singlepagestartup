import type { Meta, StoryObj } from "@storybook/react-vite";
import { Component as Order } from "../..";

const meta = {
  id: "modules-ecommerce-models-order-singlepage-deposit-summary",
  title: "Modules/Ecommerce/Order/Singlepage/Deposit/Summary",
  component: Order,
  parameters: { layout: "padded" },
  decorators: [
    (Story) => (
      <div className="@container/inputs mx-auto max-w-md">
        <Story />
      </div>
    ),
  ],
  args: {
    variant: "deposit-summary",
    language: "en",
    total: "1,000 ₽",
    accountName: "Personal account ·· 4821",
    fee: "0 ₽",
    balanceAfter: "127,480.50 ₽",
  },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Order>, { variant: "deposit-summary" }>
>;
export default meta;
export const Default: StoryObj<typeof meta> = {};
