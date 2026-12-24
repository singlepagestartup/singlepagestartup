import { Component as Subject } from "../..";
import type { Meta, StoryObj } from "@storybook/react";

const meta = {
  id: "modules-rbac-models-subject-singlepage-admin-v2-form",
  title: "Modules/RBAC/Subject/Singlepage/admin-v2-form",
  component: Subject,
  parameters: {
    layout: "fullscreen",
  },
  args: { variant: "admin-v2-form" },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Subject>, { variant: "admin-v2-form" }>
>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  name: "default",
};
