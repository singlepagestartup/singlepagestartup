import type { Meta, StoryObj } from "@storybook/react-vite";
import { Component as Funnel } from "../../index";
import fixture from "../admin-v2-table/data.json";
const meta = {
  id: "modules-crm-models-funnel-singlepage-admin-v2-card",
  title: "Modules/CRM/Funnel/Singlepage/admin-v2-card",
  component: Funnel,
  args: { variant: "admin-v2-card", id: fixture.records[0].id },
  argTypes: { id: { control: "text" } },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Funnel>, { variant: "admin-v2-card" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
