import { cn } from "@sps/shared-frontend-client-utils";
import type { IComponentPropsExtended } from "./interface";

export function Component({
  data,
  language,
  slots,
  children,
  className,
  variant,
}: IComponentPropsExtended) {
  const account = slots?.walletAccounts;
  const ru = language === "ru";
  return (
    <section
      data-module="website-builder"
      data-model="widget"
      data-id={data.id}
      data-variant={variant}
      className={cn(
        "w-full min-w-0 bg-muted text-foreground [overflow-wrap:anywhere]",
        data.className,
        className,
      )}
    >
      <div className="mx-auto grid w-full min-w-0 max-w-7xl gap-6 px-4 py-8 sm:px-6 lg:px-8">
        <header className="min-w-0">
          <div className="flex min-h-11 flex-wrap items-center justify-between gap-4">
            {account?.heading ?? (
              <h1 className="text-3xl leading-9 font-semibold tracking-tight">
                {data.title?.[language] ||
                  data.title?.en ||
                  (ru ? "Счета" : "Accounts")}
              </h1>
            )}
          </div>
          {account?.navigation && (
            <div className="mt-4 border-b border-border">
              {account.navigation}
            </div>
          )}
        </header>
        {children}
      </div>
    </section>
  );
}
