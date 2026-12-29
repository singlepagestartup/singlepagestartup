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
      className={cn("w-full min-w-0", data.className, className)}
    >
      <div className="mx-auto grid w-full min-w-0 max-w-7xl gap-5 px-4 py-6 sm:px-6 sm:py-8">
        <header className="min-w-0 rounded-2xl border bg-background">
          <div className="flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
            {account?.heading ?? (
              <h1 className="text-2xl font-semibold">
                {data.title?.[language] ||
                  data.title?.en ||
                  (ru ? "Счета" : "Accounts")}
              </h1>
            )}
          </div>
          {account?.navigation && (
            <div className="border-t px-4 sm:px-6">{account.navigation}</div>
          )}
        </header>
        {children}
      </div>
    </section>
  );
}
