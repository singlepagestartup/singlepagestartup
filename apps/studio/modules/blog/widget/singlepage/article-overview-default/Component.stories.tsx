import { Component as Widget } from "../..";
import type { Meta, StoryObj } from "@storybook/react";

import { defaultArticleOverviewDefaultProps } from "./Component";

const meta = {
  id: "modules-blog-models-widget-singlepage-article-overview-default",
  title: "Modules/Blog/Widget/Singlepage/Article/Overview",
  component: Widget,
  parameters: {
    layout: "fullscreen",
  },
  args: {
    ...defaultArticleOverviewDefaultProps,
    variant: "article-overview-default",
    access: "locked",
  },
} satisfies Meta<
  Extract<
    React.ComponentProps<typeof Widget>,
    { variant: "article-overview-default" }
  >
>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};
