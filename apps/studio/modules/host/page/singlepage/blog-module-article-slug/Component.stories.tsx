import { Component as Page } from "../..";
import type { Meta, StoryObj } from "@storybook/react";
import { frameworkArticlePreviews } from "../../../../blog/article";

const meta = {
  id: "modules-host-models-page-singlepage-blog-module-article-slug",
  title: "Modules/Host/Page/Singlepage/Blog/Article/Overview",
  component: Page,
  parameters: {
    layout: "fullscreen",
  },
  args: {
    variant: "blog-module-article-slug",
    articleSlug: frameworkArticlePreviews[0].slug,
    access: "locked",
  },
  argTypes: {
    access: { control: "select", options: ["locked", "guest", "granted"] },
    articleSlug: {
      control: "select",
      options: frameworkArticlePreviews.map((article) => article.slug),
    },
  },
} satisfies Meta<
  Extract<
    React.ComponentProps<typeof Page>,
    { variant: "blog-module-article-slug" }
  >
>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};
