import { cn } from "@sps/shared-frontend-client-utils";
import type { IComponentPropsExtended } from "./interface";

export function Component(props: IComponentPropsExtended) {
  return (
    <div
      data-module="blog"
      data-relation="articles-to-file-storage-module-files"
      data-variant={props.variant}
      data-id={props.data.id}
      className={cn("min-w-0", props.data.className, props.className)}
    >
      {props.children}
    </div>
  );
}
