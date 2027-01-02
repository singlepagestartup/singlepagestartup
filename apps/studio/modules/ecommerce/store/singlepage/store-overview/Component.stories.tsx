import { Component as Store } from "../..";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { preview } from "../../../../ecommerce/store/shared/preview";
const meta = {
  id: "modules-ecommerce-models-store-singlepage-store-overview",
  title: "Modules/Ecommerce/Store/Singlepage/Store/Overview",
  component: Store,
  args: {
    variant: "store-overview",
    data: preview.data,
    navigate: preview.navigate,
    en: true,
  },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Store>, { variant: "store-overview" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
