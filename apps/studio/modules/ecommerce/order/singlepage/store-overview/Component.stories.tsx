import { Component as Order } from "../..";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { preview } from "../../../../ecommerce/store/shared/preview";
const meta = {
  id: "modules-ecommerce-models-order-singlepage-store-overview",
  title: "Modules/Ecommerce/Order/Singlepage/Store/Overview",
  component: Order,
  args: {
    variant: "store-overview",
    data: preview.data,
    id: "ЗК-514",
    en: true,
    navigate: preview.navigate,
    update: preview.update,
  },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Order>, { variant: "store-overview" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
