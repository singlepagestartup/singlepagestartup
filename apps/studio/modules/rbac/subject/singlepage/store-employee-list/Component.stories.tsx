import { Component as Subject } from "../..";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { preview } from "../../../../ecommerce/store/shared/preview";
const meta = {
  id: "modules-rbac-models-subject-singlepage-store-employee-list",
  title: "Modules/RBAC/Subject/Singlepage/Store/Employee/List",
  component: Subject,
  args: {
    variant: "store-employee-list",
    data: preview.data,
    en: true,
    navigate: preview.navigate,
  },
} satisfies Meta<
  Extract<
    React.ComponentProps<typeof Subject>,
    { variant: "store-employee-list" }
  >
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
