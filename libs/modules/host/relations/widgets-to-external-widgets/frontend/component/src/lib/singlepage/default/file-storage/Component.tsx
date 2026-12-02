import { IExternalWidgetProps } from "../interface";
import { Component as FileStorageModuleWidget } from "@sps/file-storage/models/widget/frontend/component";

export function Component(props: IExternalWidgetProps) {
  return (
    <FileStorageModuleWidget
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
        return data?.map((entity, index) => {
          return (
            <FileStorageModuleWidget
              language={props.language}
              key={index}
              isServer={props.isServer}
              variant={entity.variant as any}
              data={entity}
            />
          );
        });
      }}
    </FileStorageModuleWidget>
  );
}
