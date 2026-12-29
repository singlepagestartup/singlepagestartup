import { IComponentPropsExtended } from "./interface";
import { cn } from "@sps/shared-frontend-client-utils";
import { Component as Form } from "@sps/crm/models/form/frontend/component";

export function Component(props: IComponentPropsExtended) {
  return (
    <div
      data-module="crm"
      data-relation="widgets-to-forms"
      data-id={props.data.id}
      data-variant={props.variant}
      className={cn("w-full flex", props.data.className, props.className)}
    >
      {props.children ?? (
        <Form
          language={props.language}
          isServer={props.isServer}
          variant="find-by-id"
          id={props.data?.formId}
        >
          {({ data: entity }) =>
            entity ? (
              <Form
                key={entity.id}
                isServer={props.isServer}
                variant={entity.variant as any}
                data={entity}
                language={props.language}
              />
            ) : null
          }
        </Form>
      )}
    </div>
  );
}
