import { IExternalWidgetProps } from "../interface";
import { Component as FileStorageModuleWidget } from "@sps/file-storage/models/widget/frontend/component";

export function Component(props: IExternalWidgetProps) {
  return (
    <FileStorageModuleWidget
      language={props.language}
      isServer={props.isServer}
      variant="find-by-id"
      id={props.data.externalWidgetId}
    >
      {({ data: entity }) =>
        entity ? (
          <FileStorageModuleWidget
            language={props.language}
            key={entity.id}
            isServer={props.isServer}
            variant={entity.variant as any}
            data={entity}
          />
        ) : null
      }
    </FileStorageModuleWidget>
  );
}
