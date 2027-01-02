import { fn } from "storybook/test";
import { Component as Store } from "../..";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { preview } from "../../../../ecommerce/store/shared/preview";
const meta = {
  id: "modules-ecommerce-models-store-singlepage-store-form",
  title: "Modules/Ecommerce/Store/Singlepage/Store/Form",
  component: Store,
  args: {
    variant: "store-form",
    en: true,
    companies: preview.companies,
    onSave: fn(),
  },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Store>, { variant: "store-form" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Edit: Story = { args: { data: preview.data } };
