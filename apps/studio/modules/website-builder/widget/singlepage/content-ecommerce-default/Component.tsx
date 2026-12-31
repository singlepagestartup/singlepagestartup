import type { IComponentProps } from "./interface";
export function Component({
  title,
  action,
  children,
  headingLevel,
}: IComponentProps) {
  const Heading = headingLevel === 2 ? "h2" : "h1";
  return (
    <section
      data-module="website-builder"
      data-model="widget"
      data-variant="content-ecommerce-default"
      className="mx-auto w-full min-w-0 max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8 lg:has-[>div>[data-slot=content-with-sidebar]]:grid lg:grid-cols-[minmax(0,1fr)_auto] lg:grid-rows-[auto_1fr] lg:gap-x-10"
    >
      <header className="flex min-h-11 min-w-0 flex-wrap items-center justify-between gap-4 has-[+div>[data-slot=content-with-sidebar]]:min-h-0 lg:col-start-1 lg:row-start-1 lg:has-[+div>[data-slot=content-with-sidebar]]:z-10">
        <Heading className="min-w-0 text-3xl font-semibold leading-9 tracking-tight text-foreground [overflow-wrap:anywhere] [header:has(+div>[data-slot=content-with-sidebar])_&]:max-sm:text-2xl">
          {title}
        </Heading>
        {action}
      </header>
      <div className="min-w-0 w-full lg:has-[>[data-slot=content-with-sidebar]]:contents">
        {children}
      </div>
    </section>
  );
}
