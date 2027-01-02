import { Component as Widget } from "../..";
import type { Meta, StoryObj } from "@storybook/react";
const meta = {
  id: "modules-rbac-models-widget-singlepage-subject-me-authentication-registration-split",
  title:
    "Modules/RBAC/Widget/Singlepage/Subject/Me/Authentication/Registration",
  component: Widget,
  parameters: { layout: "fullscreen" },
  args: {
    language: "en",
    variant: "subject-me-authentication-registration-split",
  },
} satisfies Meta<
  Extract<
    React.ComponentProps<typeof Widget>,
    { variant: "subject-me-authentication-registration-split" }
  >
>;
export default meta;
export const Default: StoryObj<typeof meta> = {};
