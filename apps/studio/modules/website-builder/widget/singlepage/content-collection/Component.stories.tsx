import { useState } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight } from "lucide-react";
import type { Meta, StoryObj } from "@storybook/react";
import { Component as Widget } from "../..";
import type { ComponentProps } from "react";

const meta = {
  id: "modules-website-builder-models-widget-singlepage-content-collection",
  title: "Modules/Website-Builder/Widget/Singlepage/content-collection",
  component: Widget,
  args: {
    variant: "content-collection",
    title: "Community",
    description: "Stories and projects shared by the community.",
    className: "sm:grid-cols-2 lg:grid-cols-3",
    children: ["First item", "Second item", "Third item"].map((title) => (
      <article
        key={title}
        className="rounded-2xl border border-border bg-card p-6"
      >
        {title}
      </article>
    )),
    footer: (
      <nav
        aria-label="Collection pages"
        className="flex items-center justify-between gap-3"
      >
        <p className="text-sm text-muted-foreground">Page 1 of 2</p>
        <button
          type="button"
          className="min-h-11 rounded-xl border border-border bg-card px-4 text-sm"
        >
          Next
        </button>
      </nav>
    ),
  },
} satisfies Meta<
  Extract<ComponentProps<typeof Widget>, { variant: "content-collection" }>
>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Grid: Story = {};
export const Stack: Story = {
  args: {
    title: undefined,
    description: undefined,
    className: "grid-cols-1",
    footer: undefined,
    children: (
      <article className="rounded-2xl border border-border bg-card p-6">
        <h1 className="text-3xl font-semibold">Rendered model heading</h1>
        <p className="mt-3 text-muted-foreground">
          A model can own its detail heading inside an unlabelled frame.
        </p>
      </article>
    ),
  },
};

function ArticleSlides() {
  const [page, setPage] = useState(0);
  const items = [
    {
      title: "Начните с наблюдения",
      text: "Вспомните момент, когда читатель остановился. Опишите, что он увидел и что сделал дальше.",
    },
    {
      title: "Покажите результат",
      text: "Повторите задачу с новым текстом. Сравните, как изменился путь читателя.",
    },
  ];
  return (
    <div className="mx-auto max-w-3xl">
      <Widget
        variant="content-collection"
        spacing="page"
        title="Как проверить текст"
        className="grid-cols-1"
      >
        <section className="overflow-hidden rounded-2xl border border-border bg-card">
          <div className="space-y-3 p-6 sm:p-8" aria-live="polite">
            <h3 className="text-xl font-semibold tracking-tight">
              {items[page].title}
            </h3>
            <p className="leading-7">{items[page].text}</p>
            <a
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
              href="#example"
            >
              Открыть пример <ArrowUpRight className="size-4" />
            </a>
          </div>
          <div className="flex items-center justify-between gap-4 border-t border-border px-6 py-3">
            <span className="text-sm tabular-nums text-muted-foreground">
              {page + 1} / {items.length}
            </span>
            <div className="flex gap-2">
              {[-1, 1].map((step) => (
                <button
                  key={step}
                  type="button"
                  className="grid size-10 place-items-center rounded-full border border-border hover:bg-accent disabled:opacity-40"
                  aria-label={
                    step === 1 ? "Следующий слайд" : "Предыдущий слайд"
                  }
                  disabled={!items[page + step]}
                  onClick={() => setPage(page + step)}
                >
                  {step === 1 ? (
                    <ArrowRight className="size-4" />
                  ) : (
                    <ArrowLeft className="size-4" />
                  )}
                </button>
              ))}
            </div>
          </div>
        </section>
      </Widget>
    </div>
  );
}

export const Publication: Story = { render: () => <ArticleSlides /> };
