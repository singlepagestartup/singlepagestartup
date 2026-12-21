import type { Meta, StoryObj } from "@storybook/react-vite";
import { Component as Execution } from "../../index";
import fixture from "../admin-v2-table/data.json";
const meta = {
  id: "modules-rbac-models-execution-singlepage-admin-v2-card",
  title: "Modules/RBAC/Execution/Singlepage/admin-v2-card",
  component: Execution,
  args: { variant: "admin-v2-card", id: fixture.records[0].id },
  argTypes: { id: { control: "text" } },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Execution>, { variant: "admin-v2-card" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
