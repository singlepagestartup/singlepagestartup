import { Skeleton } from "@sps/shared-ui-shadcn/skeleton";
import { settingsFormStyles } from "@sps/shared-ui-shadcn/form/styles";

interface IStoreSkeletonProps {
  language: string;
}

interface IStoreHeaderSkeletonProps {
  catalog?: boolean;
}

export function StoreNavigationSkeleton({
  catalog,
}: IStoreHeaderSkeletonProps) {
  return (
    <div aria-hidden="true">
      <div className="flex flex-wrap gap-x-3 border-t border-border px-4 sm:gap-x-5 sm:px-6">
        {[
          "w-20",
          "w-24",
          "w-20",
          "w-24",
          "w-28",
          "w-20",
          "w-24",
          "w-20",
          "w-28",
        ].map((width, index) => (
          <div key={index} className="flex h-11 items-center">
            <Skeleton className={`h-4 motion-reduce:animate-none ${width}`} />
          </div>
        ))}
      </div>
      {catalog && (
        <div className="flex flex-wrap gap-1 border-t border-border px-4 py-2 sm:px-6">
          {["w-24", "w-28", "w-36", "w-20"].map((width) => (
            <div key={width} className="flex h-9 items-center px-2">
              <Skeleton className={`h-4 motion-reduce:animate-none ${width}`} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function StoreHeaderSkeleton({ catalog }: IStoreHeaderSkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className="overflow-hidden rounded-2xl border border-border bg-card"
    >
      <div className="px-5 py-6 sm:px-6 sm:py-8">
        <Skeleton className="h-9 w-2/3 max-w-sm motion-reduce:animate-none" />
      </div>
      <StoreNavigationSkeleton catalog={catalog} />
    </div>
  );
}

export function StoreFieldsSkeleton({ language }: IStoreSkeletonProps) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={language === "ru" ? "Загрузка полей" : "Loading fields"}
      className="grid max-w-xl gap-4"
    >
      {["w-24", "w-32", "w-20"].map((width) => (
        <div key={width} aria-hidden="true" className="grid gap-2">
          <Skeleton className={`h-4 motion-reduce:animate-none ${width}`} />
          <Skeleton className="h-10 w-full motion-reduce:animate-none" />
        </div>
      ))}
    </div>
  );
}

export function StoreFormSkeleton({ language }: IStoreSkeletonProps) {
  return (
    <div className={`${settingsFormStyles.panel} grid min-w-0 gap-5`}>
      <Skeleton className="h-8 w-1/2 max-w-xs motion-reduce:animate-none" />
      <StoreFieldsSkeleton language={language} />
      <Skeleton className="h-10 w-32 motion-reduce:animate-none" />
    </div>
  );
}

export function StoreDetailSkeleton({ language }: IStoreSkeletonProps) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={language === "ru" ? "Загрузка данных" : "Loading details"}
      className={`${settingsFormStyles.panel} grid min-w-0 gap-5`}
    >
      <Skeleton className="h-8 w-1/2 max-w-xs motion-reduce:animate-none" />
      <div aria-hidden="true" className="grid gap-5 sm:grid-cols-2">
        {["w-2/3", "w-1/2", "w-3/4", "w-2/5"].map((width) => (
          <div key={width} className="grid gap-2">
            <Skeleton className="h-3 w-20 motion-reduce:animate-none" />
            <Skeleton className={`h-5 motion-reduce:animate-none ${width}`} />
          </div>
        ))}
      </div>
    </div>
  );
}
