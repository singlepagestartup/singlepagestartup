import type { Meta, StoryObj } from "@storybook/react-vite";
import { Component as Widget } from "../../index";

const meta = {
  id: "modules-website-builder-models-widget-singlepage-admin-v2-table",
  title: "Modules/Website-Builder/Widget/Singlepage/admin-v2-table",
  component: Widget,
  argTypes: {
    empty: { control: "boolean" },
    deleted: { control: "boolean" },
    permissions: {
      control: "select",
      options: ["full", "restore", "destroy", "view", "none"],
    },
    outcome: { control: "select", options: ["success", "conflict", "error"] },
  },
  args: { variant: "admin-v2-table", empty: false },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Widget>, { variant: "admin-v2-table" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};

export const Empty: Story = { args: { empty: true } };

export const Deleted: Story = { args: { deleted: true } };
export const DeletedEmpty: Story = { args: { deleted: true, empty: true } };
export const ReadOnly: Story = { args: { deleted: true, permissions: "view" } };
export const NoAccess: Story = { args: { permissions: "none" } };
export const RestoreOnly: Story = {
  args: { deleted: true, permissions: "restore" },
};
export const RestoreConflict: Story = {
  args: { deleted: true, outcome: "conflict" },
};
export const ConfirmDestroy: Story = {
  args: { deleted: true, confirmDestroy: true },
};
export const DestroyError: Story = {
  args: { deleted: true, confirmDestroy: true, outcome: "error" },
};
