import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ComponentProps } from "react";
import { Component as Model } from "../..";

const meta = {
  id: "modules-host-models-page-singlepage-rbac-module-subject-me-blog-module-publication-workspace",
  title: "Modules/Host/Page/Singlepage/RBAC/Subject/Me/Blog/Publication/Find",
  component: Model,
  parameters: { layout: "fullscreen" },
  args: {
    language: "en",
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
export const Guest: Story = { args: { access: "guest" } };
export const NoProfile: Story = { args: { access: "no-profile" } };
export const Empty: Story = { args: { empty: true } };
export const Loading: Story = { args: { state: "loading" } };
export const Error: Story = { args: { state: "error" } };
