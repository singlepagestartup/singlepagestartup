import type { Meta, StoryObj } from "@storybook/react";
import { Component as Widget } from "../..";
import type { ComponentProps } from "react";
import type { variant } from "./interface";

const meta = {
  id: "modules-rbac-models-widget-singlepage-subject-me-blog-module-publication-workspace",
  title:
    "Modules/RBAC/Widget/Singlepage/subject-me-blog-module-publication-workspace",
  component: Widget,
  parameters: { layout: "fullscreen" },
  args: { variant: "subject-me-blog-module-publication-workspace" },
} satisfies Meta<
  Extract<ComponentProps<typeof Widget>, { variant: typeof variant }>
>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = { name: "default" };
export const Empty: Story = { args: { empty: true } };
