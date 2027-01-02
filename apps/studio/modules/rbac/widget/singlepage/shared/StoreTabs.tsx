import type { ComponentProps, ReactNode } from "react";

export function StoreTabs({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <nav
      aria-label={label}
      className="grid grid-cols-2 sm:flex sm:flex-wrap gap-1 border-t border-border px-3 py-2 sm:px-5"
    >
      {children}
    </nav>
  );
}

export function StoreTab({
  children,
  onClick,
  "aria-current": current,
}: Pick<ComponentProps<"button">, "children" | "onClick" | "aria-current">) {
  return (
    <button
      type="button"
      aria-current={current}
      onClick={onClick}
      className="relative inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg px-1 py-3 text-sm font-semibold text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-[current=page]:text-foreground sm:px-4"
    >
      {children}
      {current === "page" && (
        <span
          aria-hidden
          className="absolute bottom-1.5 left-1/2 h-1 w-4 -translate-x-1/2 rounded-full bg-primary"
        />
      )}
    </button>
  );
}
