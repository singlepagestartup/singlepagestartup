import { useId, useRef, useState } from "react";
import { Button, Icon, kit, Surface } from "../primitives";

const articles = [
  {
    id: "clay",
    title: "Как выбрать глину для первой чашки",
    summary: "Глина с мелким шамотом хорошо держит форму и медленно сохнет.",
    category: "Материалы",
    status: "draft",
  },
  {
    id: "glaze",
    title: "Зачем делать пробные выкрасы перед обжигом большой партии глазури",
    summary:
      "Одна и та же глазурь выглядит по-разному на белой и красной глине.",
    category: "Практика",
    status: "review",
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
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const matches = articles.filter((article) =>
    article.title.toLowerCase().includes(query.trim().toLowerCase()),
  );

  return (
    <div className="@container/posts">
      <div className="grid min-w-0 gap-3 rounded-3xl bg-[var(--workspace-brand-background)] p-2 @[16rem]/posts:p-3 @[26rem]/posts:gap-4 @[26rem]/posts:p-4">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 @[26rem]/posts:gap-3">
          <div className="relative min-w-0">
            <label htmlFor={id} className="sr-only">
              Поиск публикаций
            </label>
            <Icon
              name="magnifying-glass"
              size={16}
              className={`pointer-events-none absolute start-4 top-1/2 hidden -translate-y-1/2 @[16rem]/posts:block ${kit.muted}`}
            />
            <input
              id={id}
              ref={input}
              type="search"
              value={query}
              placeholder="Поиск"
              className={`${kit.field} @max-[16rem]/posts:px-2 @[16rem]/posts:ps-11`}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          <div
            role="group"
            aria-label="Вид публикаций"
            className="flex rounded-xl border border-[var(--workspace-brand-line)] bg-[var(--workspace-brand-surface)] p-px"
          >
            {[false, true].map((byRow) => {
              const selected = list === byRow;
              const label = byRow ? "Список" : "Сетка";
              return (
                <Button
                  key={label}
                  aria-pressed={selected}
                  aria-label={label}
                  title={label}
                  variant="icon"
                  className={`rounded-lg ${selected ? "bg-[var(--workspace-brand-line)]/65 text-[var(--workspace-brand-foreground)]" : ""}`}
                  onClick={() => setList(byRow)}
                >
                  <Icon name={byRow ? "list" : "squares-four"} />
                </Button>
              );
            })}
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
                    : `${kit.card} grid min-h-44 content-start gap-4`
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
                  : `${kit.muted} opacity-60`
              }
            />
            <p
              role={sample === "error" ? "alert" : "status"}
              className={
                sample === "error"
                  ? "text-sm font-medium"
                  : `text-sm ${kit.muted}`
              }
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
            {matches.map((article) => (
              <li
                key={article.id}
                className={
                  list
                    ? "grid min-w-0 items-center gap-3 p-4 @[24rem]/posts:p-5 @[34rem]/posts:grid-cols-[minmax(0,1fr)_auto]"
                    : `${kit.card} flex flex-col gap-5 @max-[24rem]/posts:p-4`
                }
              >
                <div className="grid min-w-0 gap-2">
                  <h4
                    className={`text-base font-semibold leading-6 [overflow-wrap:anywhere] ${list ? "" : "@[24rem]/posts:text-lg"}`}
                  >
                    {article.title}
                  </h4>
                  <p
                    className={`max-w-prose text-sm leading-[22px] ${kit.muted}`}
                  >
                    {article.summary}
                  </p>
                </div>
                <div
                  className={`flex flex-wrap items-center gap-2 text-xs ${kit.muted} ${list ? "@[34rem]/posts:flex-col @[34rem]/posts:items-end" : "mt-auto justify-between"}`}
                >
                  <span>{article.category}</span>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full py-1 ${article.status === "review" ? `px-2 ${kit.review}` : ""}`}
                  >
                    <span
                      aria-hidden="true"
                      className={`size-1.5 rounded-full bg-current ${article.status === "draft" ? "opacity-45" : "opacity-75"}`}
                    />
                    {article.status === "draft" ? "Черновик" : "На проверке"}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div
        role="group"
        aria-label="Состояние примера"
        className={`mt-3 flex flex-wrap items-center gap-x-4 text-xs ${kit.muted}`}
      >
        <span className="w-full @[30rem]/posts:w-auto">Состояние примера</span>
        {Object.entries(samples).map(([key, label]) => (
          <Button
            key={key}
            variant="plain"
            aria-pressed={sample === key}
            className="text-xs font-medium aria-pressed:text-[var(--workspace-brand-foreground)] aria-pressed:underline"
            onClick={() => setSample(key as keyof typeof samples)}
          >
            {label}
          </Button>
        ))}
      </div>
    </div>
  );
}
