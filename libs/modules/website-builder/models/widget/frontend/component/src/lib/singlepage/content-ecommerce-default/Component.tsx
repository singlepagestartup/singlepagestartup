import { internationalization } from "@sps/shared-configuration";
import { TipTap } from "@sps/shared-ui-shadcn";
import { TipTapContent } from "@sps/shared-ui-shadcn/tiptap/content";
import { cn } from "@sps/shared-frontend-client-utils";
import type { IComponentPropsExtended } from "./interface";

export function Component(props: IComponentPropsExtended) {
  const language = props.language || internationalization.defaultLanguage.code;
  const title = props.data.title?.[language];
  const subtitle = props.data.subtitle?.[language];
  const workPage = props.slots?.workPage;
  const heading = workPage && (workPage.title ?? title);
  const showStoredTitle =
    !workPage || (workPage.detailsLabel && title !== heading);
  const intro =
    (showStoredTitle && title) ||
    subtitle ||
    props.data.description?.[language] ? (
      <header className="min-w-0 space-y-3 lg:col-start-1 lg:row-start-1 lg:z-10">
        {showStoredTitle && title ? (
          <h2 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            {title}
          </h2>
        ) : null}
        {subtitle ? (
          <TipTapContent
            className="text-sm leading-6 text-muted-foreground"
            typography="inherit"
            value={subtitle}
          />
        ) : null}
        {props.data.description?.[language] ? (
          <div className="text-base leading-7 text-muted-foreground">
            <TipTap value={props.data.description[language] || ""} />
          </div>
        ) : null}
      </header>
    ) : null;
  return (
    <section
      id={props.data.anchor || undefined}
      data-module="website-builder"
      data-model="widget"
      data-id={props.data.id}
      data-variant={props.variant}
      className={cn(
        "mx-auto w-full min-w-0 max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8",
        // A two-column child shares the heading row so its sidebar can start beside the heading.
        "lg:has-[>div>[data-slot=content-with-sidebar]]:grid lg:grid-cols-[minmax(0,1fr)_auto] lg:grid-rows-[auto_1fr] lg:gap-x-10",
        props.data.className,
        props.className,
      )}
    >
      {heading && (
        <header className="flex min-h-11 min-w-0 items-center">
          <h1 className="min-w-0 text-3xl font-semibold leading-9 tracking-tight text-foreground [overflow-wrap:anywhere]">
            {heading}
          </h1>
        </header>
      )}
      {!workPage?.detailsLabel && intro}
      <div className="w-full min-w-0 lg:has-[>[data-slot=content-with-sidebar]]:contents">
        {props.children}
      </div>
      {workPage?.detailsLabel && intro && (
        <details className="max-w-3xl text-sm">
          <summary className="min-h-11 w-fit cursor-pointer rounded-xl py-3 font-medium hover:underline focus-visible:outline-2 focus-visible:outline-offset-2">
            {workPage.detailsLabel}
          </summary>
          {intro}
        </details>
      )}
    </section>
  );
}
