import { Component as Funnel } from "../..";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { preview } from "../../../../ecommerce/store/shared/preview";
const meta = {
  id: "modules-crm-models-funnel-singlepage-store-list",
  title: "Modules/CRM/Funnel/Singlepage/Store/List",
  component: Funnel,
  args: {
    variant: "store-list",
    data: preview.data,
    navigate: preview.navigate,
    en: true,
  },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Funnel>, { variant: "store-list" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
