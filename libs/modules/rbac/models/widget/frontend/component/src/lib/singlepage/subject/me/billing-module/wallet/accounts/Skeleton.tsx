import { Skeleton as Placeholder } from "@sps/shared-ui-shadcn/skeleton";

export function Skeleton() {
  return (
    <div aria-hidden="true" className="grid min-w-0 gap-4">
      <div className="grid min-w-0 gap-4 rounded-2xl border bg-card px-5 pt-4 sm:px-6">
        <Placeholder className="h-7 w-2/3 max-w-xs motion-reduce:animate-none" />
        <div className="flex h-11 items-center gap-5 border-t">
          <Placeholder className="h-4 w-16 motion-reduce:animate-none" />
          <Placeholder className="h-4 w-24 motion-reduce:animate-none" />
          <Placeholder className="h-4 w-32 motion-reduce:animate-none" />
        </div>
      </div>
      <div className="grid min-w-0 gap-5 rounded-2xl border bg-card p-5 sm:p-6">
        <Placeholder className="h-6 w-24 motion-reduce:animate-none" />
        <Placeholder className="h-10 w-1/2 max-w-48 motion-reduce:animate-none" />
        <Placeholder className="h-9 w-36 motion-reduce:animate-none" />
      </div>
    </div>
  );
}
