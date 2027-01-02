import { Component as Subject } from "../..";
import type { Meta, StoryObj } from "@storybook/react-vite";

const meta = {
  id: "modules-rbac-models-subject-singlepage-me-privacy",
  title: "Modules/RBAC/Subject/Singlepage/Me/Privacy",
  component: Subject,
  args: { variant: "me-privacy", language: "en" },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Subject>, { variant: "me-privacy" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
