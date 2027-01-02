import { variant, type IComponentProps } from "./interface";
import {
  workspaceTable,
  WorkspaceNotice,
} from "../../../../shared/record-table";
import { Skeleton } from "@sps/shared-ui-shadcn/skeleton";
import { ChevronRight, FilePenLine, Newspaper } from "lucide-react";

const columns =
  "grid min-w-0 grid-cols-[minmax(0,1fr)_1rem] items-center gap-x-3 px-5 md:gap-x-4 " +
  workspaceTable.orders;

const row = columns + " gap-y-1.5 py-4";
const chevron =
  "col-start-2 row-start-1 row-span-4 md:col-start-5 md:row-span-1 md:row-start-1";

const titleWidths = ["w-1/2", "w-2/3", "w-3/5", "w-4/5"];

function LoadingRows({ en }: { en: boolean }) {
  return (
    <div role="status">
      <span className="sr-only">{en ? "Loading…" : "Загрузка…"}</span>
      <div aria-hidden className="divide-y divide-border">
        {titleWidths.map((width, index) => (
          <Skeleton
            key={width}
            className={
              row + " rounded-none bg-transparent motion-reduce:animate-none"
            }
          >
            <div className="flex min-w-0 items-center gap-3">
              <div className="hidden size-10 shrink-0 rounded-xl bg-foreground/10 md:block" />
              <div className="flex-1 space-y-2 py-1">
                <div className={width + " h-3 rounded bg-foreground/10"} />
                {index === titleWidths.length - 1 && (
                  <div className="h-3 w-1/2 rounded bg-foreground/10 md:hidden" />
                )}
              </div>
            </div>
            <div className="flex h-4 items-center md:h-5">
              <div className="h-3 w-24 max-w-full rounded bg-foreground/10" />
            </div>
            <div className="h-6 w-20 max-w-full rounded-full bg-foreground/10" />
            <div className="flex h-4 items-center md:h-5">
              <div className="h-3 w-24 max-w-full rounded bg-foreground/10" />
            </div>
            <div className={chevron + " size-4 rounded bg-foreground/10"} />
          </Skeleton>
        ))}
      </div>
    </div>
  );
}

export function Component({
  language,
  loading,
  items,
  rows,
  onSelect,
}: IComponentProps) {
  const en = language === "en";
  if (!loading && items.length === 0) {
    return (
      <div
        data-module="blog"
        data-model="article"
        data-variant={variant}
        data-ds-block="blog.article.publication-list"
      >
        <WorkspaceNotice
          icon={Newspaper}
          title={en ? "No articles yet" : "Статей пока нет."}
          description={
            en
              ? "Create your first article and save it as a draft."
              : "Создайте первую статью и сохраните её как черновик."
          }
        />
      </div>
    );
  }
  const access = en
    ? {
        public: "Public article",
        private: "Private blocks",
        paid: "Paid blocks",
      }
    : {
        public: "Открытая статья",
        private: "Закрытые блоки",
        paid: "Платные блоки",
      };
  return (
    <section
      data-module="blog"
      data-model="article"
      data-variant={variant}
      data-ds-block="blog.article.publication-list"
      className={workspaceTable.card}
    >
      <div
        aria-hidden
        className={workspaceTable.header + " hidden py-3 md:block"}
      >
        <div className={columns}>
          <span>{en ? "Article" : "Статья"}</span>
          <span>{en ? "Updated" : "Изменена"}</span>
          <span>{en ? "Status" : "Статус"}</span>
          <span>{en ? "Access" : "Доступ"}</span>
        </div>
      </div>
      {loading ? (
        <LoadingRows en={en} />
      ) : (
        <ul
          aria-label={en ? "Articles" : "Статьи"}
          className="divide-y divide-border"
        >
          {items.map((article) => {
            const Icon = article.published ? Newspaper : FilePenLine;
            const title =
              article.draft[language].title ||
              article.draft[en ? "ru" : "en"].title;
            return (
              <li
                key={article.id}
                data-module="blog"
                data-model="article"
                data-variant={variant}
                data-id={article.id}
                className="min-w-0"
              >
                <button
                  type="button"
                  className={columns + " gap-y-1.5 " + workspaceTable.row}
                  ref={(button) => {
                    if (button) rows?.current.set(article.id, button);
                    else rows?.current.delete(article.id);
                  }}
                  onClick={() => onSelect(article.id)}
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <span className={workspaceTable.icon + " hidden md:grid"}>
                      <Icon aria-hidden size={20} />
                    </span>
                    <span className="min-w-0 font-semibold [overflow-wrap:anywhere]">
                      {title}
                    </span>
                  </span>
                  <time
                    dateTime={article.date}
                    className="col-start-1 row-start-2 text-xs text-muted-foreground tabular-nums md:col-start-2 md:row-start-1 md:text-sm"
                  >
                    <span className="sr-only">
                      {en ? "Updated " : "Изменена "}
                    </span>
                    {new Date(article.date).toLocaleDateString(
                      en ? "en-US" : "ru-RU",
                      { dateStyle: "medium", timeZone: "UTC" },
                    )}
                  </time>
                  <span
                    className={
                      "col-start-1 row-start-3 w-fit max-w-full rounded-full px-2.5 py-1 text-xs font-medium [overflow-wrap:anywhere] md:col-start-3 md:row-start-1 " +
                      (article.published
                        ? "bg-primary/20 text-foreground/80"
                        : "bg-muted text-muted-foreground")
                    }
                  >
                    {article.published
                      ? en
                        ? "Published"
                        : "Опубликована"
                      : en
                        ? "Draft"
                        : "Черновик"}
                  </span>
                  <span className="col-start-1 row-start-4 text-xs text-muted-foreground [overflow-wrap:anywhere] md:col-start-4 md:row-start-1 md:text-sm">
                    {access[article.access]}
                  </span>
                  <ChevronRight
                    aria-hidden
                    size={16}
                    className={
                      chevron +
                      " text-muted-foreground group-hover:text-foreground"
                    }
                  />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
