import { StoreRowsSkeleton } from "@sps/shared-frontend-components/singlepage/store-management-table/Skeleton";
import { Skeleton } from "@sps/shared-ui-shadcn/skeleton";
import { StoreHeaderSkeleton } from "../subject/me/ecommerce-module/store/Skeleton";
import { storeList } from "./primitives";

interface IWorkspaceSkeletonProps {
  language: string;
}

export function KanbanSkeleton({ language }: IWorkspaceSkeletonProps) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={language === "ru" ? "Загрузка доски" : "Loading board"}
      className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-3"
    >
      {["w-1/3", "w-2/3", "w-1/2"].map((width) => (
        <div
          key={width}
          aria-hidden="true"
          className="grid gap-3 rounded-xl border border-border p-3"
        >
          <Skeleton className={`h-5 motion-reduce:animate-none ${width}`} />
          <Skeleton className="h-24 motion-reduce:animate-none" />
          <Skeleton className="h-24 motion-reduce:animate-none" />
        </div>
      ))}
    </div>
  );
}

export function WorkspaceSkeleton({
  language,
  view,
}: IWorkspaceSkeletonProps & { view?: "kanban" | "table" }) {
  return (
    <div className="grid min-w-0 gap-4">
      <StoreHeaderSkeleton />
      <div className={storeList.panel}>
        <Skeleton className="h-8 w-40 motion-reduce:animate-none" />
        <Skeleton className="h-10 motion-reduce:animate-none" />
        <div className="grid min-w-0 gap-3 sm:grid-cols-3">
          {["funnel", "assignee", "status"].map((key) => (
            <Skeleton key={key} className="h-10 motion-reduce:animate-none" />
          ))}
        </div>
        {view === "table" ? (
          <StoreRowsSkeleton language={language} />
        ) : (
          <KanbanSkeleton language={language} />
        )}
      </div>
    </div>
  );
}
