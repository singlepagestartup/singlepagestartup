import { Button } from "@sps/shared-ui-shadcn/button";
import { settingsFormStyles } from "@sps/shared-ui-shadcn/form/styles";
import { Skeleton } from "@sps/shared-ui-shadcn/skeleton";
import type { LucideIcon } from "lucide-react";

export const workspaceTable = {
  card: "min-w-0 overflow-hidden rounded-2xl border border-border bg-card text-card-foreground",
  header:
    "border-b border-border bg-muted/40 text-xs font-medium text-muted-foreground",
  row: "group w-full min-w-0 cursor-pointer py-4 text-start text-sm transition-colors hover:bg-muted active:bg-border motion-reduce:transition-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
  icon: "size-10 shrink-0 place-items-center rounded-xl bg-muted text-muted-foreground group-hover:bg-card group-hover:text-foreground",
  companies:
    "sm:grid-cols-[minmax(0,3fr)_minmax(5rem,1fr)_minmax(6rem,1fr)_1rem]",
  orders:
    "md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_1rem]",
};

interface WorkspaceNoticeProps {
  embedded?: boolean;
  heading?: "h1" | "h2";
  icon: LucideIcon;
  title: string;
  description?: string;
  role?: "alert" | "status";
  action?: { label: string } & ({ href: string } | { onClick: () => void });
}

export function WorkspaceNotice({
  icon: Icon,
  title,
  description,
  action,
  embedded,
  heading: Heading = "h2",
  role = "status",
}: WorkspaceNoticeProps) {
  const button = settingsFormStyles.primary + " mt-6 w-full sm:w-auto";
  return (
    <section className={embedded ? undefined : workspaceTable.card}>
      <div className="flex min-h-83 flex-col items-center justify-center px-6 py-10 text-center">
        <span className="mb-4 grid size-12 place-items-center rounded-2xl bg-muted text-muted-foreground">
          <Icon aria-hidden className="size-6" />
        </span>
        <div role={role} className="max-w-sm [overflow-wrap:anywhere]">
          <Heading
            className={
              action
                ? "text-xl font-semibold tracking-tight"
                : "text-lg font-medium text-muted-foreground"
            }
          >
            {title}
          </Heading>
          {description && (
            <p className={settingsFormStyles.description}>{description}</p>
          )}
        </div>
        {action &&
          ("href" in action ? (
            <Button asChild className={button}>
              <a target="_top" href={action.href}>
                {action.label}
              </a>
            </Button>
          ) : (
            <Button type="button" className={button} onClick={action.onClick}>
              {action.label}
            </Button>
          ))}
      </div>
    </section>
  );
}

export type WorkspaceList = "companies" | "orders" | "accounts";

export function WorkspaceTableSkeleton({
  list,
  language,
}: {
  list: WorkspaceList;
  language: "en" | "ru";
}) {
  const columns =
    list === "accounts"
      ? "sm:grid-cols-[minmax(0,2fr)_minmax(0,1.5fr)_minmax(0,1.5fr)_1rem]"
      : workspaceTable[list];
  const grid =
    "grid grid-cols-[minmax(0,1fr)_auto_1rem] items-center gap-4 px-5 " +
    columns;
  return (
    <section className={workspaceTable.card} role="status">
      <span className="sr-only">
        {language === "en" ? "Loading…" : "Загрузка…"}
      </span>
      <div aria-hidden className="divide-y divide-border">
        {[0, 1, 2].map((index) => (
          <Skeleton
            key={index}
            className={
              grid +
              " motion-reduce:animate-none rounded-none " +
              (index ? "bg-transparent py-4" : "bg-muted/40 py-3")
            }
          >
            <div className="flex min-w-0 items-center gap-3">
              {index > 0 && (
                <div className="size-10 shrink-0 rounded-xl bg-foreground/10" />
              )}
              <div className="grid min-w-0 flex-1 gap-2">
                <div
                  className={
                    index
                      ? "h-3 w-2/3 max-w-48 rounded bg-foreground/10"
                      : "h-4 w-16 rounded bg-foreground/10"
                  }
                />
                {index > 0 && (
                  <div className="h-2 w-1/2 max-w-24 rounded bg-foreground/10" />
                )}
              </div>
            </div>
            {list === "orders" && (
              <div className="hidden h-3 w-20 rounded bg-foreground/10 md:block" />
            )}
            <div
              className={
                "h-3 w-16 rounded bg-foreground/10 " +
                (list === "orders" ? "hidden md:block" : "hidden sm:block") +
                (list === "companies" ? " justify-self-end" : "")
              }
            />
            <div className="h-3 w-16 justify-self-end rounded bg-foreground/10" />
            {index > 0 && <div className="size-4 rounded bg-foreground/10" />}
          </Skeleton>
        ))}
      </div>
    </section>
  );
}
