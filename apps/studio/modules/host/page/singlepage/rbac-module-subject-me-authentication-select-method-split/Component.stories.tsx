import { Component as Page } from "../..";
import type { Meta, StoryObj } from "@storybook/react";
const meta = {
  id: "modules-host-models-page-singlepage-rbac-module-subject-me-authentication-select-method-split",
  title:
    "Modules/Host/Page/Singlepage/rbac-module-subject-me-authentication-select-method-split",
  component: Page,
  parameters: { layout: "fullscreen" },
  args: {
    variant: "rbac-module-subject-me-authentication-select-method-split",
  },
} satisfies Meta<
  Extract<
    React.ComponentProps<typeof Page>,
    { variant: "rbac-module-subject-me-authentication-select-method-split" }
  >
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = { name: "Вход по почте" };
export const English: Story = { args: { language: "en" } };
export const LoggedOut: Story = {
  name: "После выхода",
  args: { loggedOut: true },
};
