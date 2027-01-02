import { Component as Widget } from "../../../..";
import type { Meta, StoryObj } from "@storybook/react";
const meta = {
  id: "modules-website-builder-models-widget-singlepage-content-forgot-password-split",
  title:
    "Modules/Website-Builder/Widget/Singlepage/Content/Forgot Password/Split",
  component: Widget,
  parameters: { layout: "fullscreen" },
  args: {
    language: "en",
    variant: "content-forgot-password-split",
    children: (
      <div className="rounded-2xl border border-dashed border-border p-6">
        RBAC form slot
      </div>
    ),
  },
} satisfies Meta<
  Extract<
    React.ComponentProps<typeof Widget>,
    { variant: "content-forgot-password-split" }
  >
>;
export default meta;
export const Default: StoryObj<typeof meta> = {};
