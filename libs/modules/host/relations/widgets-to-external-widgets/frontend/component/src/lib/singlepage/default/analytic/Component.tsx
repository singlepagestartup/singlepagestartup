import { IExternalWidgetProps } from "../interface";
import { Component as AnalyticModuleWidget } from "@sps/analytic/models/widget/frontend/component";

export function Component(props: IExternalWidgetProps) {
  return (
    <AnalyticModuleWidget
      language={props.language}
      isServer={props.isServer}
      variant="find-by-id"
      id={props.data.externalWidgetId}
    >
      {({ data: entity }) =>
        entity ? (
          <AnalyticModuleWidget
            language={props.language}
            key={entity.id}
            isServer={props.isServer}
            variant={entity.variant as any}
            data={entity}
          />
        ) : null
      }
    </AnalyticModuleWidget>
  );
}
