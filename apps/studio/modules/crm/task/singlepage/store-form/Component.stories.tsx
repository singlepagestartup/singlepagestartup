import { fn } from "storybook/test";
import { Component as Task } from "../..";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { preview } from "../../../../ecommerce/store/shared/preview";
const meta = {
  id: "modules-crm-models-task-singlepage-store-form",
  title: "Modules/CRM/Task/Singlepage/Store/Form",
  component: Task,
  args: {
    variant: "store-form",
    data: preview.data,
    en: true,
    navigate: preview.navigate,
    update: preview.update,
    onSaved: fn(),
  },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Task>, { variant: "store-form" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Edit: Story = { args: { original: preview.data.crm.tasks[0] } };
