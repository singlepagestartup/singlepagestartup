import { IComponentPropsExtended } from "./interface";
import { cn } from "@sps/shared-frontend-client-utils";
import { Component as Option } from "@sps/crm/models/option/frontend/component";
import type { IModel as IOption } from "@sps/crm/models/option/sdk/model";

export function Component(props: IComponentPropsExtended) {
  const renderOption = (option: IOption) => (
    <Option
      key={option.id}
      isServer={props.isServer}
      variant={option.variant as any}
      dataSource="props"
      data={option}
      language={props.language}
    />
  );
  return (
    <span
      data-module="crm"
      data-relation="inputs-to-options"
      data-id={props.data.id}
      data-variant={props.variant}
      className={cn("w-full flex flex-col", props.className)}
    >
      {props.option && props.option.id === props.data.optionId ? (
        renderOption(props.option)
      ) : (
        <Option
          language={props.language}
          variant="find"
          isServer={props.isServer}
          apiProps={{
            params: {
              filters: {
                and: [
                  {
                    column: "id",
                    method: "eq",
                    value: props.data.optionId,
                  },
                ],
              },
            },
          }}
        >
          {({ data }) => data?.map(renderOption)}
        </Option>
      )}
    </span>
  );
}
