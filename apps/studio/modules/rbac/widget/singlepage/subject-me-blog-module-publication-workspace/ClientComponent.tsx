"use client";

import { Button } from "@sps/shared-ui-shadcn/button";
import { settingsFormStyles } from "@sps/shared-ui-shadcn/form/styles";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@sps/shared-ui-shadcn/select/primitives";
import { ChevronRight, Newspaper, Plus } from "lucide-react";
import { useId } from "react";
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
  const authorField = useId();
  return (
    <div data-module="rbac" data-model="widget" data-variant={variant}>
      <WebsiteBuilderModuleWidget
        variant="content-ecommerce-default"
        title="Мои публикации"
      >
        <section className={settingsFormStyles.panel + " grid gap-5"}>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div
              className={settingsFormStyles.label + " max-w-full sm:min-w-48"}
            >
              <label htmlFor={authorField}>Профиль автора</label>
              <Select defaultValue="maria">
                <SelectTrigger
                  id={authorField}
                  className={settingsFormStyles.field}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="maria">Мария Волкова</SelectItem>
                  <SelectItem value="studio">Студия Волковой</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-wrap gap-3">
              <Button
                type="button"
                variant="outline"
                className={settingsFormStyles.secondary}
              >
                Продукты для публикаций
              </Button>
              <Button type="button" className={settingsFormStyles.primary}>
                <Plus aria-hidden="true" className="size-4" />
                Новая статья
              </Button>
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
