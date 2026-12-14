import { ChevronRight, Newspaper, Plus } from "lucide-react";
import { Component as WebsiteBuilderModuleWidget } from "../../../../website-builder/widget";
import { variant, type IComponentProps } from "./interface";

const articles = [
  { title: "Редакционный календарь", access: "Открытая", date: "11 декабря" },
  {
    title: "Дизайн-система в работе",
    access: "Платный доступ",
    date: "10 декабря",
  },
  {
    title: "Заметки к следующему выпуску",
    access: "Закрытая",
    date: "8 декабря",
  },
];

export function Component({ empty }: IComponentProps) {
  return (
    <div data-module="rbac" data-model="widget" data-variant={variant}>
      <WebsiteBuilderModuleWidget
        variant="content-ecommerce-default"
        title="Мои публикации"
      >
        <section className="grid min-w-0 gap-5 rounded-2xl border border-border bg-card p-5 sm:p-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <label className="grid gap-2 text-sm font-semibold">
              Профиль автора
              <select className="min-h-12 rounded-xl border border-border bg-card px-4 font-normal">
                <option>Мария Волкова</option>
                <option>Студия Волковой</option>
              </select>
            </label>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                className="min-h-11 rounded-xl border border-border px-5 text-sm font-semibold"
              >
                Продукты для публикаций
              </button>
              <button
                type="button"
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground"
              >
                <Plus aria-hidden="true" className="size-4" />
                Новая статья
              </button>
            </div>
          </div>
          {empty ? (
            <p className="text-sm text-muted-foreground">
              У этого профиля пока нет публикаций.
            </p>
          ) : (
            <ul className="grid gap-2">
              {articles.map((article) => (
                <li key={article.title}>
                  <button
                    type="button"
                    className="grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 rounded-2xl border border-border p-3 text-left text-sm sm:grid-cols-[auto_minmax(0,1fr)_9rem_7rem_auto]"
                  >
                    <span className="grid size-10 place-items-center rounded-xl bg-muted">
                      <Newspaper aria-hidden="true" className="size-5" />
                    </span>
                    <span className="font-semibold">{article.title}</span>
                    <span className="col-start-2 text-muted-foreground sm:col-start-auto">
                      {article.access}
                    </span>
                    <span className="col-start-2 text-muted-foreground sm:col-start-auto">
                      {article.date}
                    </span>
                    <ChevronRight
                      aria-hidden="true"
                      className="col-start-3 row-start-1 size-4 sm:col-start-5"
                    />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </WebsiteBuilderModuleWidget>
    </div>
  );
}
