import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  adminPath,
  adminStory,
  hostPages,
  storyHref,
} from "../framework/routes";

const pages = Object.entries({ ...hostPages, [adminPath]: adminStory });
function RouteDirectory() {
  const [query, setQuery] = useState("");
  const matches = pages.filter(([path, story]) =>
    (path + " " + story).includes(query.trim().toLowerCase()),
  );
  return (
    <main
      className="min-h-screen bg-muted px-4 py-8 text-foreground sm:p-10"
      lang="ru"
    >
      <div className="mx-auto grid max-w-5xl gap-6">
        <header className="grid gap-2">
          <h1 className="text-3xl font-semibold tracking-tight">
            Страницы Host
          </h1>
          <p className="text-sm leading-6 text-muted-foreground">
            Выберите адрес для просмотра в Storybook. В квадратных скобках
            указаны параметры страницы. Данные в примерах локальные.
          </p>
        </header>
        <label className="flex flex-wrap items-center gap-4">
          <input
            type="search"
            className="h-12 min-w-0 flex-1 rounded-xl border border-border bg-card px-4 outline-offset-2 focus:outline-2 focus:outline-muted-foreground"
            aria-label="Поиск по адресу или названию истории"
            placeholder="Например, /ecommerce или wallet"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <span
            className="text-sm tabular-nums text-muted-foreground"
            role="status"
          >
            {matches.length} из {pages.length}
          </span>
        </label>
        <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
          {matches.map(([path, story]) => (
            <li key={path}>
              <a
                className="grid gap-1 px-5 py-4 hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2"
                href={storyHref(story)}
                target="_top"
              >
                <span className="text-sm font-semibold [overflow-wrap:anywhere]">
                  {path}
                </span>
                <span className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
                  {story.replace("--", " / ")}
                </span>
              </a>
            </li>
          ))}
          {!matches.length && (
            <li className="p-6 text-sm text-muted-foreground">
              Совпадений нет. Измените запрос.
            </li>
          )}
        </ul>
      </div>
    </main>
  );
}
const meta = {
  id: "modules-host-routes",
  title: "Modules/Host/Routes",
  component: RouteDirectory,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof RouteDirectory>;
export default meta;
export const All: StoryObj<typeof meta> = { name: "Все маршруты" };
