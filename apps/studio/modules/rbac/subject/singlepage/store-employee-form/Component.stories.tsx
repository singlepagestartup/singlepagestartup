import { Component as Subject } from "../..";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { preview } from "../../../../ecommerce/store/shared/preview";
const meta = {
  id: "modules-rbac-models-subject-singlepage-store-employee-form",
  title: "Modules/RBAC/Subject/Singlepage/Store/Employee/Form",
  component: Subject,
  args: {
    variant: "store-employee-form",
    data: preview.data,
    en: true,
    navigate: preview.navigate,
    update: preview.update,
  },
} satisfies Meta<
  Extract<
    React.ComponentProps<typeof Subject>,
    { variant: "store-employee-form" }
  >
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Edit: Story = { args: { original: preview.data.crm.people[0] } };
