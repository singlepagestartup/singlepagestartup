import { IExternalWidgetProps } from "../interface";
import { Component as AnalyticModuleWidget } from "@sps/analytic/models/widget/frontend/component";

export function Component(props: IExternalWidgetProps) {
  return (
    <AnalyticModuleWidget
      language={props.language}
      isServer={props.isServer}
      variant="find"
      apiProps={{
        params: {
          filters: {
            and: [
              {
                column: "id",
                method: "eq",
                value: props.data.externalWidgetId,
              },
            ],
          },
        },
      }}
    >
      {({ data }) => {
        return data?.map((entity) => {
          return (
            <AnalyticModuleWidget
              language={props.language}
              key={entity.id}
              isServer={props.isServer}
              variant={entity.variant as any}
              data={entity}
            />
          );
        });
      }}
    </AnalyticModuleWidget>
  );
}
