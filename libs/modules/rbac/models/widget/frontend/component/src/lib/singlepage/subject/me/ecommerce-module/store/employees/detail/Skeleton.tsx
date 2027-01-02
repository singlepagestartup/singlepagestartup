import { Skeleton } from "@sps/shared-ui-shadcn/skeleton";
import { ChatWorkspaceSkeleton } from "@sps/ui-adapter";
import { StoreRowsSkeleton } from "@sps/shared-frontend-components/singlepage/store-management-table/Skeleton";
import { storeList } from "../../../../../../subject-me-crm-module-store-workspace/primitives";

interface IEmployeeProfileSkeletonProps {
  language: string;
}

export function EmployeeProfileSkeleton({
  language,
}: IEmployeeProfileSkeletonProps) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={
        language === "ru"
          ? "Загрузка профиля сотрудника"
          : "Loading employee profile"
      }
      className="grid w-full min-w-0 gap-6"
    >
      <div aria-hidden="true" className="grid min-w-0 gap-6">
        <div className="flex items-center gap-4 rounded-2xl border border-l-4 border-border bg-card p-4 sm:p-5">
          <Skeleton className="size-12 shrink-0 rounded-xl motion-reduce:animate-none" />
          <div className="grid flex-1 gap-1">
            <Skeleton className="h-5 w-32 motion-reduce:animate-none" />
            <Skeleton className="h-8 w-2/3 max-w-64 motion-reduce:animate-none sm:h-9" />
          </div>
          <Skeleton className="size-10 shrink-0 rounded-md motion-reduce:animate-none" />
        </div>
        <ChatWorkspaceSkeleton language={language} embedded />
        <div className={storeList.panel}>
          <Skeleton className="h-7 w-48 motion-reduce:animate-none" />
          <StoreRowsSkeleton language={language} />
        </div>
      </div>
    </div>
  );
}
