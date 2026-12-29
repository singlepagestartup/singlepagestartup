import { IComponentPropsExtended } from "./interface";
import { cn } from "@sps/shared-frontend-client-utils";
import { Component as Input } from "@sps/crm/models/input/frontend/component";

export function Component(props: IComponentPropsExtended) {
  return (
    <div
      data-module="crm"
      data-relation="steps-to-inputs"
      data-id={props.data.id}
      data-variant={props.variant}
      className={cn("w-full flex flex-col", props.className)}
    >
      <Input
        language={props.language}
        variant="find-by-id"
        isServer={props.isServer}
        id={props.data.inputId}
      >
        {({ data: entity }) =>
          entity ? (
            <Input
              key={entity.id}
              isServer={props.isServer}
              variant={entity.variant as any}
              data={entity}
              dataSource="props"
              form={props.form}
              disabled={props.disabled}
              language={props.language}
              path={props.path}
            />
          ) : null
        }
      </Input>
    </div>
  );
}
