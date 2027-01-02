import { Component as Store } from "../..";
import type { Meta, StoryObj } from "@storybook/react-vite";

const meta = {
  id: "modules-ecommerce-models-store-singlepage-store-header",
  title: "Modules/Ecommerce/Store/Singlepage/Store/Header",
  component: Store,
  args: {
    variant: "store-header",
    title: "North Workshop",
    language: "en",
    storeId: "forma",
    section: "products",
  },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Store>, { variant: "store-header" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
