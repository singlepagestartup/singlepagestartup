import { Skeleton } from "@sps/shared-ui-shadcn/skeleton";
import { keyLabels } from "./labels";

interface IProviderKeySkeletonProps {
  language: string;
}

export function ProviderKeyFieldsSkeleton({
  language,
}: IProviderKeySkeletonProps) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={keyLabels(language).loading}
      className="grid gap-4"
    >
      <div aria-hidden="true" className="grid w-full min-w-0 max-w-xl gap-4">
        <Skeleton className="h-48 rounded-xl motion-reduce:animate-none sm:h-40" />
        <div className="flex justify-between gap-2">
          <Skeleton className="h-10 w-32 motion-reduce:animate-none" />
          <Skeleton className="h-10 w-28 motion-reduce:animate-none" />
        </div>
      </div>
    </div>
  );
}
