import { IComponentPropsExtended } from "./interface";
import { cn } from "@sps/shared-frontend-client-utils";
import { Component as Step } from "@sps/crm/models/step/frontend/component";

export function Component(props: IComponentPropsExtended) {
  return (
    <div
      data-module="crm"
      data-relation="forms-to-steps"
      data-id={props.data.id}
      data-variant={props.variant}
      className={cn("w-full flex flex-col", props.className)}
    >
      <Step
        language={props.language}
        variant="find-by-id"
        isServer={props.isServer}
        id={props.data.stepId}
      >
        {({ data: entity }) =>
          entity ? (
            <Step
              key={entity.id}
              isServer={props.isServer}
              variant="default"
              data={entity}
              dataSource="props"
              language={props.language}
              form={props.form}
              disabled={props.disabled}
              path={props.path}
            />
          ) : null
        }
      </Step>
    </div>
  );
}
