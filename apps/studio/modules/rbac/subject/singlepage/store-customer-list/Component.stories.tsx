import { Component as Subject } from "../..";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { preview } from "../../../../ecommerce/store/shared/preview";
const meta = {
  id: "modules-rbac-models-subject-singlepage-store-customer-list",
  title: "Modules/RBAC/Subject/Singlepage/Store/Customer/List",
  component: Subject,
  args: {
    variant: "store-customer-list",
    data: preview.data,
    en: true,
    navigate: preview.navigate,
  },
} satisfies Meta<
  Extract<
    React.ComponentProps<typeof Subject>,
    { variant: "store-customer-list" }
  >
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
