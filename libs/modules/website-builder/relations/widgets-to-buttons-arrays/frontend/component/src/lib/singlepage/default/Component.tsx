import type { IComponentPropsExtended as IAdditionalProps } from "../additional/interface";
import type { IComponentPropsExtended as IExtraProps } from "../extra/interface";
import type { IComponentPropsExtended } from "./interface";
import { Component as ButtonsArray } from "@sps/website-builder/models/buttons-array/frontend/component";
import { cn } from "@sps/shared-frontend-client-utils";

export function Component(
  props: IComponentPropsExtended | IAdditionalProps | IExtraProps,
) {
  return (
    <div
      data-module="website-builder"
      data-relation="widgets-to-buttons-arrays"
      data-id={props.data?.id || ""}
      data-variant={props.variant}
      className={cn("w-full flex", props.data.className, props.className)}
    >
      <ButtonsArray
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
                  value: props.data.buttonsArrayId,
                },
              ],
            },
          },
        }}
      >
        {({ data }) => {
          return data?.map((entity) => {
            return (
              <ButtonsArray
                key={entity.id}
                isServer={props.isServer}
                variant={entity.variant as any}
                dataSource="props"
                data={entity}
                language={props.language}
              />
            );
          });
        }}
      </ButtonsArray>
    </div>
  );
}
