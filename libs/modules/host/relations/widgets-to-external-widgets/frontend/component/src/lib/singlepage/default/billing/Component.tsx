import { IExternalWidgetProps } from "../interface";
import { Component as BillingModuleWidget } from "@sps/billing/models/widget/frontend/component";

export function Component(props: IExternalWidgetProps) {
  return (
    <BillingModuleWidget
      language={props.language}
      isServer={props.isServer}
      variant="find-by-id"
      id={props.data.externalWidgetId}
    >
      {({ data: entity }) =>
        entity ? (
          <BillingModuleWidget
            language={props.language}
            key={entity.id}
            isServer={props.isServer}
            variant={entity.variant as any}
            data={entity}
          />
        ) : null
      }
    </BillingModuleWidget>
  );
}
