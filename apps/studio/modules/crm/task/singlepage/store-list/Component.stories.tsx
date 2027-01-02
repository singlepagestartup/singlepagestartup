import { Component as Task } from "../..";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { preview } from "../../../../ecommerce/store/shared/preview";
import { fn } from "storybook/test";
const meta = {
  id: "modules-crm-models-task-singlepage-store-list",
  title: "Modules/CRM/Task/Singlepage/Store/List",
  component: Task,
  args: {
    variant: "store-list",
    tasks: preview.data.crm.tasks,
    en: true,
    source: "employee",
    onSelect: fn(),
  },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Task>, { variant: "store-list" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Order: Story = { args: { source: "order" } };
