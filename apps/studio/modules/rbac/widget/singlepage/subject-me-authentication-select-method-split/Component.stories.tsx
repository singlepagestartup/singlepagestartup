import { Component as Widget } from "../..";
import type { Meta, StoryObj } from "@storybook/react";
const meta = {
  id: "modules-rbac-models-widget-singlepage-subject-me-authentication-select-method-split",
  title:
    "Modules/RBAC/Widget/Singlepage/subject-me-authentication-select-method-split",
  component: Widget,
  parameters: { layout: "fullscreen" },
  args: { variant: "subject-me-authentication-select-method-split" },
} satisfies Meta<
  Extract<
    React.ComponentProps<typeof Widget>,
    { variant: "subject-me-authentication-select-method-split" }
  >
>;
export default meta;
export const Default: StoryObj<typeof meta> = {};
