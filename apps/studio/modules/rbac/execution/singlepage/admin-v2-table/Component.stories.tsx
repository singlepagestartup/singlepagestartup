import type { Meta, StoryObj } from "@storybook/react-vite";
import { Component as Execution } from "../../index";
const meta = {
  id: "modules-rbac-models-execution-singlepage-admin-v2-table",
  title: "Modules/RBAC/Execution/Singlepage/admin-v2-table",
  component: Execution,
  args: { variant: "admin-v2-table", empty: false },
  argTypes: { empty: { control: "boolean" } },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Execution>, { variant: "admin-v2-table" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Empty: Story = { args: { empty: true } };
