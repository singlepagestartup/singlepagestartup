import type { Meta, StoryObj } from "@storybook/react-vite";
import { Component as Funnel } from "../../index";
const meta = {
  id: "modules-crm-models-funnel-singlepage-admin-v2-table",
  title: "Modules/CRM/Funnel/Singlepage/admin-v2-table",
  component: Funnel,
  args: { variant: "admin-v2-table", empty: false },
  argTypes: { empty: { control: "boolean" } },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Funnel>, { variant: "admin-v2-table" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Empty: Story = { args: { empty: true } };
