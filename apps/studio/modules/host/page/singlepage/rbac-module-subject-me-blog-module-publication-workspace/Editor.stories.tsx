import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ComponentProps } from "react";
import { Component as Model } from "../..";

const meta = {
  id: "modules-host-models-page-singlepage-rbac-module-subject-me-blog-module-publication-editor",
  title: "Modules/Host/Page/Singlepage/RBAC/Subject/Me/Blog/Publication/Edit",
  component: Model,
  parameters: { layout: "fullscreen" },
  args: {
    language: "en",
    screen: "edit",
    variant: "rbac-module-subject-me-blog-module-publication-workspace",
  },
} satisfies Meta<
  Extract<
    ComponentProps<typeof Model>,
    { variant: "rbac-module-subject-me-blog-module-publication-workspace" }
  >
>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const New: Story = { args: { screen: "new" } };
export const AccessDenied: Story = { args: { access: "denied" } };
export const SaveError: Story = { args: { saveError: true } };
