import { IComponentPropsExtended } from "./interface";
import { cn } from "@sps/shared-frontend-client-utils";
import { Component as Request } from "@sps/crm/models/request/frontend/component";

export function Component(props: IComponentPropsExtended) {
  return (
    <div
      data-module="crm"
      data-relation="forms-to-requests"
      data-id={props.data.id}
      data-variant={props.variant}
      className={cn("w-full flex", props.data.className, props.className)}
    >
      <Request
        language={props.language}
        isServer={props.isServer}
        variant="find-by-id"
        id={props.data?.requestId}
      >
        {({ data: entity }) =>
          entity ? (
            <Request
              key={entity.id}
              isServer={props.isServer}
              variant={entity.variant as any}
              data={entity}
              language={props.language}
            />
          ) : null
        }
      </Request>
    </div>
  );
}
