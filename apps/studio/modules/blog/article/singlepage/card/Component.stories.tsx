import { Component as Article, frameworkArticlePreviews } from "../..";
import type { Meta, StoryObj } from "@storybook/react";

const meta = {
  id: "modules-blog-models-article-singlepage-card",
  title: "Modules/Blog/Article/Singlepage/Card",
  component: Article,
  parameters: { layout: "padded" },
  args: { ...frameworkArticlePreviews[0], variant: "card" },
  render: (args) => (
    <div className="mx-auto grid max-w-7xl items-start gap-6 md:grid-cols-2 xl:grid-cols-3">
      {(["balanced", "editorial", "compact", "module", "guide"] as const).map(
        (layout) => (
          <section className="min-w-0" key={layout}>
            <h2 className="mb-3 text-sm font-semibold capitalize text-foreground">
              {layout}
            </h2>
            <Article
              {...args}
              layout={layout}
              variant="card"
              actionLabel={layout === "guide" ? "Read guide" : undefined}
            />
          </section>
        ),
      )}
    </div>
  ),
} satisfies Meta<
  Extract<React.ComponentProps<typeof Article>, { variant: "card" }>
>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
