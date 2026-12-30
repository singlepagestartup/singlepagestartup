import type { IComponentProps } from "./interface";
export function Component({ title, action, children }: IComponentProps) {
  return (
    <section
      data-module="website-builder"
      data-model="widget"
      data-variant="content-ecommerce-default"
      className="mx-auto w-full min-w-0 max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8"
    >
      <header className="flex min-h-11 min-w-0 flex-wrap items-center justify-between gap-4">
        <h1 className="min-w-0 text-3xl font-semibold leading-9 tracking-tight text-foreground [overflow-wrap:anywhere]">
          {title}
        </h1>
        {action}
      </header>
      <div className="min-w-0 w-full">{children}</div>
    </section>
  );
}
