import type { Meta, StoryObj } from "@storybook/react-vite";
import { Component as Stage } from "../../index";
const meta = {
  id: "modules-crm-models-stage-singlepage-admin-v2-table",
  title: "Modules/CRM/Stage/Singlepage/admin-v2-table",
  component: Stage,
  args: { variant: "admin-v2-table", empty: false },
  argTypes: { empty: { control: "boolean" } },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Stage>, { variant: "admin-v2-table" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Empty: Story = { args: { empty: true } };
