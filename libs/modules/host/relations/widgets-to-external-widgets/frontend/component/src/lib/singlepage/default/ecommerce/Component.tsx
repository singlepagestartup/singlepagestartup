import { IExternalWidgetProps } from "../interface";
import { Component as EcommerceModuleWidget } from "@sps/ecommerce/models/widget/frontend/component";

export function Component(
  props: IExternalWidgetProps & {
    language: string;
  },
) {
  return (
    <EcommerceModuleWidget
      language={props.language}
      isServer={props.isServer}
      variant="find-by-id"
      id={props.data.externalWidgetId}
    >
      {({ data: entity }) =>
        entity ? (
          <EcommerceModuleWidget
            key={entity.id}
            isServer={props.isServer}
            variant={entity.variant as any}
            dataSource="props"
            data={entity}
            language={props.language}
          />
        ) : null
      }
    </EcommerceModuleWidget>
  );
}
