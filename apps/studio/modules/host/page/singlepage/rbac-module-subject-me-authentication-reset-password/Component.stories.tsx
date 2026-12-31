import { Component as Page } from "../..";
import type { Meta, StoryObj } from "@storybook/react";
const meta = {
  id: "modules-host-models-page-singlepage-rbac-module-subject-me-authentication-reset-password",
  title:
    "Modules/Host/Page/Singlepage/RBAC/Subject/Me/Authentication/Password Recovery",
  component: Page,
  parameters: { layout: "fullscreen" },
  args: { variant: "rbac-module-subject-me-authentication-reset-password" },
} satisfies Meta<
  Extract<
    React.ComponentProps<typeof Page>,
    { variant: "rbac-module-subject-me-authentication-reset-password" }
  >
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = { name: "Reset password" };
export const English: Story = { args: { language: "en" } };
export const ForgotPassword: Story = {
  name: "Request reset link",
  args: { mode: "request" },
};
export const Sent: Story = { args: { mode: "request", sent: true } };
export const MissingLink: Story = { args: { missingLink: true } };
