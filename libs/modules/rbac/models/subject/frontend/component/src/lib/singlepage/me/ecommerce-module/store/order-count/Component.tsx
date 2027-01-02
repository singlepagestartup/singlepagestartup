import { Skeleton } from "@sps/shared-ui-shadcn/skeleton";
import type { IComponentPropsExtended } from "./interface";

export function Component(props: IComponentPropsExtended) {
  return (
    <div
      data-module="rbac"
      data-model="subject"
      data-id={props.apiProps.id}
      data-variant={props.variant}
      aria-busy={props.pending}
    >
      {props.failure ||
        (props.pending && !props.data ? (
          <Skeleton className="h-10 w-16 motion-reduce:animate-none" />
        ) : (
          <span className="text-4xl font-semibold tracking-tight tabular-nums">
            {props.data?.count.toLocaleString(props.language) ?? "—"}
          </span>
        ))}
    </div>
  );
}
