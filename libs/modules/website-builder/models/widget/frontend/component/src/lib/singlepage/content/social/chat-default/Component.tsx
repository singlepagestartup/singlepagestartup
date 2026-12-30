import { cn } from "@sps/shared-frontend-client-utils";
import type { IComponentPropsExtended } from "./interface";
/** Preserve the original frame; stored copy remains editable without adding a new heading. */
export function Component(props: IComponentPropsExtended) {
  return (
    <div
      id={props.data.anchor || undefined}
      data-module="website-builder"
      data-model="widget"
      data-id={props.data.id}
      data-variant={props.variant}
      className={cn(
        "w-full flex flex-col",
        props.data.className,
        // The workspace draws both the outer edge and the pane divider.
        "border-r-0",
        props.className,
      )}
    >
      {props.children}
    </div>
  );
}
