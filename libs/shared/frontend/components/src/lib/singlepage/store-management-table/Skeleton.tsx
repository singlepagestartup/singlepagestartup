import { Skeleton } from "@sps/shared-ui-shadcn/skeleton";
import { settingsFormStyles } from "@sps/shared-ui-shadcn/form/styles";

interface IStoreListSkeletonProps {
  language: string;
}

export function StoreRowsSkeleton({ language }: IStoreListSkeletonProps) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={language === "ru" ? "Загрузка списка" : "Loading list"}
      className="grid gap-2"
    >
      {["w-1/2", "w-2/3", "w-1/3", "w-2/5"].map((width) => (
        <div
          key={width}
          aria-hidden="true"
          className="flex items-center gap-4 rounded-xl border border-border p-4"
        >
          <div className="grid flex-1 gap-2">
            <Skeleton className={`h-4 motion-reduce:animate-none ${width}`} />
            <Skeleton className="h-3 w-1/4 motion-reduce:animate-none" />
          </div>
          <Skeleton className="h-5 w-16 rounded-full motion-reduce:animate-none" />
        </div>
      ))}
    </div>
  );
}

export function StoreManagementTableSkeleton({
  language,
}: IStoreListSkeletonProps) {
  return (
    <div className={`${settingsFormStyles.panel} grid min-w-0 gap-5`}>
      <div
        aria-hidden="true"
        className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between"
      >
        <Skeleton className="h-8 w-40 motion-reduce:animate-none" />
        <Skeleton className="h-10 w-full motion-reduce:animate-none sm:w-80" />
      </div>
      <StoreRowsSkeleton language={language} />
      <div
        aria-hidden="true"
        className="flex items-center justify-between border-t border-border pt-4"
      >
        <Skeleton className="h-4 w-16 motion-reduce:animate-none" />
        <Skeleton className="h-9 w-36 motion-reduce:animate-none" />
      </div>
    </div>
  );
}
