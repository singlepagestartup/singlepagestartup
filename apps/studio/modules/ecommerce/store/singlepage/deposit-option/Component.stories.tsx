import type { Meta, StoryObj } from "@storybook/react-vite";
import { Component as Store } from "../..";

const meta = {
  id: "modules-ecommerce-models-store-singlepage-deposit-option",
  title: "Modules/Ecommerce/Store/Singlepage/Deposit/Bank option",
  component: Store,
  parameters: { layout: "padded" },
  decorators: [
    (Story) => (
      <div className="@container/inputs mx-auto max-w-xs">
        <Story />
      </div>
    ),
  ],
  args: {
    variant: "deposit-option",
    store: { id: "a", title: "Bank A" },
    name: "bank",
  },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Store>, { variant: "deposit-option" }>
>;
export default meta;
export const Default: StoryObj<typeof meta> = {};
