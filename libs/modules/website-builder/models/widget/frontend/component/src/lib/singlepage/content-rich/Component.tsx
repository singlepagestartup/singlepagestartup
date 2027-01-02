import { TipTap } from "@sps/shared-ui-shadcn";
import { TipTapContent } from "@sps/shared-ui-shadcn/tiptap/content";
import { cn } from "@sps/shared-frontend-client-utils";
import type { IComponentPropsExtended } from "./interface";
import { Component as WidgetsToFeatures } from "@sps/website-builder/relations/widgets-to-features/frontend/component";
import { Component as WidgetsToButtonsArrays } from "@sps/website-builder/relations/widgets-to-buttons-arrays/frontend/component";
export function Component(props: IComponentPropsExtended) {
  const { data, language, isServer } = props;
  const title = data.title?.[language] || data.title?.en;
  const subtitle = data.subtitle?.[language] || data.subtitle?.en;
  const description = data.description?.[language] || data.description?.en;
  if (props.typography === "article")
    return (
      <section
        data-module="website-builder"
        data-model="widget"
        data-id={data.id}
        data-variant={props.variant}
        className={cn("min-w-0 space-y-5", data.className, props.className)}
      >
        {title && (
          <h2 className="text-2xl font-semibold leading-tight tracking-tight sm:text-3xl">
            {title}
          </h2>
        )}
        {subtitle && <TipTap value={subtitle} typography="article" />}
        {description && (
          <div className="min-w-0 rounded-3xl border border-border bg-card p-5 break-words sm:p-8 [&>div>:first-child]:mt-0 [&>div>:last-child]:mb-0 [&_pre]:max-w-full [&_pre]:overflow-x-auto">
            <TipTap value={description} typography="article" />
          </div>
        )}
      </section>
    );
  return (
    <section
      id={data.anchor || undefined}
      tabIndex={data.anchor ? -1 : undefined}
      aria-labelledby={title ? `${data.id}-title` : undefined}
      data-module="website-builder"
      data-model="widget"
      data-id={data.id}
      data-variant={props.variant}
      className={cn(
        "@container mx-auto w-full min-w-0 max-w-7xl px-5 py-10 @3xl:px-8 @3xl:py-14",
        "group-[&]/article-content:py-0 @3xl:group-[&]/article-content:py-0",
        data.className,
        props.className,
      )}
    >
      {subtitle ? (
        <TipTapContent
          className="text-xs font-medium uppercase tracking-widest text-muted-foreground"
          typography="inherit"
          value={subtitle}
        />
      ) : null}
      {title ? (
        <h2
          id={`${data.id}-title`}
          className="mb-5 mt-4 text-balance font-default text-3xl font-semibold leading-tight @3xl:text-4xl group-[&]/article-content:first:mt-0"
        >
          {title}
        </h2>
      ) : null}
      {description ? (
        <div className="text-base leading-8 text-muted-foreground">
          <TipTap value={description ?? ""} />
        </div>
      ) : null}
      <div className="mt-6 grid gap-4 @3xl:grid-cols-2 group-[&]/article-content:empty:hidden">
        <WidgetsToFeatures
          language={props.language}
          isServer={isServer}
          variant="find"
          apiProps={{
            params: {
              filters: {
                and: [{ column: "widgetId", method: "eq", value: data.id }],
              },
              orderBy: {
                and: [
                  { column: "orderIndex", method: "asc" },
                  { column: "id", method: "asc" },
                ],
              },
            },
          }}
        >
          {({ data: links }) =>
            links?.map((link, index) => (
              <WidgetsToFeatures
                key={link.id}
                isServer={isServer}
                variant="default"
                dataSource="props"
                data={link}
                language={language}
                className="block min-w-0"
              />
            ))
          }
        </WidgetsToFeatures>
      </div>
      <div className="mt-6 group-[&]/article-content:empty:hidden">
        <WidgetsToButtonsArrays
          language={props.language}
          isServer={isServer}
          variant="find"
          apiProps={{
            params: {
              filters: {
                and: [{ column: "widgetId", method: "eq", value: data.id }],
              },
              orderBy: {
                and: [
                  { column: "orderIndex", method: "asc" },
                  { column: "id", method: "asc" },
                ],
              },
            },
          }}
        >
          {({ data: links }) =>
            links?.map((link, index) => (
              <WidgetsToButtonsArrays
                key={link.id}
                isServer={isServer}
                variant="default"
                dataSource="props"
                data={link}
                language={language}
                className="block min-w-0"
              />
            ))
          }
        </WidgetsToButtonsArrays>
      </div>
      {props.children}
    </section>
  );
}
