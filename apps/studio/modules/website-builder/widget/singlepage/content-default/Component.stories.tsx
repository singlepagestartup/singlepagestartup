import { Component as Widget } from "../..";
import type { Meta, StoryObj } from "@storybook/react";

import {
  ContentDefault,
  defaultContentProps,
  type ContentDefaultProps,
} from "./Component";

const customContentProps: ContentDefaultProps = {
  eyebrow: "Startup override",
  title:
    "Turn a business idea into testable startup pages in one working session.",
  description:
    "This startup layer keeps the same block contract as singlepage, but changes the offer, message hierarchy, and conversion copy for the current project.",
  primaryAction: {
    label: "Review startup flow",
    href: "#startup-flow",
  },
  secondaryAction: {
    label: "Compare baseline",
    href: "#singlepage-baseline",
  },
  mediaLabel: "Startup-specific landing preview",
  mediaSrc: undefined,
};

const meta = {
  id: "modules-website-builder-models-widget-singlepage-content-default",
  title: "Modules/Website-Builder/Widget/Singlepage/content-default",
  component: Widget,
  parameters: {
    layout: "fullscreen",
  },
  args: { ...defaultContentProps, variant: "content-default" },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Widget>, { variant: "content-default" }>
>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  name: "default",
};

export const CustomContent: Story = {
  name: "custom-content",
  args: customContentProps,
};

export const CompareWithSinglepage: Story = {
  name: "compare-with-singlepage",
  render: () => (
    <main className="min-h-screen bg-[#eaf0f7] text-slate-950 tracking-normal">
      <ContentDefault {...defaultContentProps} />
      <Widget {...customContentProps} variant="content-default" />
    </main>
  ),
};
