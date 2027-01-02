import type { Meta, StoryObj } from "@storybook/react-vite";
import { Component as Subject } from "../../../../..";

const meta = {
  id: "modules-rbac-models-subject-singlepage-me-ecommerce-module-product-checkout-default",
  title: "Modules/RBAC/Subject/Singlepage/Me/Ecommerce/Product/Checkout",
  component: Subject,
  parameters: { layout: "padded" },
  args: {
    variant: "me-ecommerce-module-product-checkout-default",
    language: "en",
    methods: ["cloudpayments", "paykeeper"],
    seller: "Bank A",
    accountName: "Personal account ·· 4821",
    total: "1,000 ₽",
    ready: true,
  },
  decorators: [
    (Story) => (
      <div className="mx-auto max-w-md rounded-3xl bg-default p-6 text-default-foreground">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<
  Extract<
    React.ComponentProps<typeof Subject>,
    { variant: "me-ecommerce-module-product-checkout-default" }
  >
>;
export default meta;
export const Default: StoryObj<typeof meta> = {};
