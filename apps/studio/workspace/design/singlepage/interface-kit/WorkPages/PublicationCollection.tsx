import { useId, useRef, useState } from "react";
import { StatusBadge } from "../DataDisplay";
import { Button, Icon, kit, Surface } from "../primitives";

const articles = [
  {
    id: "clay",
    title: "Как выбрать глину для первой чашки",
    detail:
      "Для первой работы подойдёт пластичная масса с мелким шамотом. Она держит форму и медленно сохнет.",
    category: "Материалы",
    status: "Draft",
  },
  {
    id: "glaze",
    title: "Зачем делать пробные выкрасы перед обжигом большой партии глазури",
    detail:
      "Одна глазурь даёт разные оттенки на белой и красной глине. Сохраните пробу с пометкой о температуре обжига.",
    category: "Практика",
    status: "In review",
  },
] as const;

const samples = {
  ready: "Записи",
  loading: "Загрузка",
  error: "Ошибка",
} as const;

export function PublicationCollection() {
  const [list, setList] = useState(false);
  const [query, setQuery] = useState("");
  const [sample, setSample] = useState<keyof typeof samples>("ready");
  const [opened, setOpened] = useState<string>();
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const matches = articles.filter((article) =>
    article.title.toLowerCase().includes(query.trim().toLowerCase()),
  );

  return (
    <div className="@container/posts">
      <fieldset className="mb-4 flex min-w-0 flex-wrap gap-2">
        <legend className={`mb-2 text-xs ${kit.muted}`}>
          Состояние примера
        </legend>
        {Object.entries(samples).map(([key, label]) => (
          <Button
            key={key}
            variant={sample === key ? "secondary" : "plain"}
            aria-pressed={sample === key}
            className="gap-1 px-2 @[20rem]/posts:gap-2 @[20rem]/posts:px-3"
            onClick={() => setSample(key as keyof typeof samples)}
          >
            {sample === key && <Icon name="check" />}
            {label}
          </Button>
        ))}
      </fieldset>
      <div className="grid min-w-0 gap-4 rounded-3xl bg-[var(--workspace-brand-background)] p-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="grid min-w-0 flex-[1_1_12rem] gap-2">
            <label htmlFor={id} className={kit.label}>
              Поиск публикаций
            </label>
            <input
              id={id}
              ref={input}
              type="search"
              value={query}
              className={kit.field}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          <div
            role="group"
            aria-label="Вид публикаций"
            className="flex flex-wrap gap-2"
          >
            {[false, true].map((byRow) => (
              <Button
                key={String(byRow)}
                aria-pressed={list === byRow}
                variant={list === byRow ? "secondary" : "plain"}
                className="min-h-12 px-3"
                onClick={() => setList(byRow)}
              >
                <Icon name={byRow ? "list" : "squares-four"} />
                {byRow ? "Список" : "Сетка"}
              </Button>
            ))}
          </div>
        </div>
        {sample === "loading" ? (
          <div
            role="status"
            className={
              list ? kit.card : "grid gap-4 @[34rem]/posts:grid-cols-2"
            }
          >
            <span className="sr-only">Загружаем публикации</span>
            {articles.map((article) => (
              <div
                key={article.id}
                aria-hidden="true"
                className={
                  list
                    ? "grid gap-3 py-4"
                    : `${kit.card} grid min-h-56 content-start gap-4`
                }
              >
                <div className="h-4 w-24 rounded bg-[var(--workspace-brand-line)] motion-safe:animate-pulse" />
                <div className="h-6 w-4/5 rounded bg-[var(--workspace-brand-line)] motion-safe:animate-pulse" />
              </div>
            ))}
          </div>
        ) : sample === "error" || !matches.length ? (
          <Surface className="grid justify-items-center gap-3 p-5 text-center">
            <Icon
              name={sample === "error" ? "warning" : "magnifying-glass"}
              size={24}
              className={
                sample === "error"
                  ? "text-[var(--workspace-brand-danger)]"
                  : kit.muted
              }
            />
            <p
              role={sample === "error" ? "alert" : "status"}
              className="font-semibold"
            >
              {sample === "error"
                ? "Не удалось загрузить публикации"
                : "Публикаций с таким названием нет"}
            </p>
            <Button
              variant="secondary"
              onClick={() => {
                if (sample === "error") setSample("ready");
                else setQuery("");
                input.current?.focus();
              }}
            >
              {sample === "error" ? "Повторить" : "Очистить поиск"}
            </Button>
          </Surface>
        ) : (
          <ul
            aria-label="Публикации"
            className={
              list
                ? "divide-y divide-[var(--workspace-brand-line)] rounded-2xl border border-[var(--workspace-brand-line)] bg-[var(--workspace-brand-surface)]"
                : "grid gap-4 @[34rem]/posts:grid-cols-2"
            }
          >
            {matches.map((article) => {
              const expanded = opened === article.id;
              return (
                <li
                  key={article.id}
                  className={
                    list
                      ? "flex min-w-0 flex-col gap-3 p-5 @[34rem]/posts:flex-row @[34rem]/posts:items-center"
                      : `${kit.card} flex flex-col gap-4`
                  }
                >
                  <div className="grid min-w-0 flex-1 content-start gap-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className={`text-xs ${kit.muted}`}>
                        {article.category}
                      </p>
                      <StatusBadge status={article.status} />
                    </div>
                    <h4
                      className={`[overflow-wrap:anywhere] ${list ? "text-base font-semibold leading-6" : "text-2xl font-semibold leading-7"}`}
                    >
                      {article.title}
                    </h4>
                    {expanded && (
                      <p className={`text-sm leading-[22px] ${kit.muted}`}>
                        {article.detail}
                      </p>
                    )}
                  </div>
                  <Button
                    variant="plain"
                    className={
                      list
                        ? "self-start px-2 @[34rem]/posts:self-center"
                        : "mt-auto self-start px-2"
                    }
                    aria-expanded={expanded}
                    aria-label={`${expanded ? "Свернуть" : "Прочитать"} «${article.title}»`}
                    onClick={() => setOpened(expanded ? undefined : article.id)}
                  >
                    {expanded ? "Свернуть" : "Прочитать"}
                    <Icon
                      name="caret-down"
                      className={expanded ? "rotate-180" : undefined}
                    />
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
