"use client";

import "client-only";

import { cn } from "@sps/shared-frontend-client-utils";
import { FormField } from "@sps/ui-adapter";
import { getNestedValue } from "@sps/shared-utils";
import type { ISelectRenderProps } from "./interface";

export function Component<M extends { id?: string }, V>(
  props: ISelectRenderProps<M, V>,
) {
  return (
    <div
      data-module={props.module}
      data-variant={props.variant}
      className={cn("w-full", props.className)}
      {...(props.type === "relation"
        ? {
            "data-relation": props.name,
          }
        : {
            "data-model": props.name,
          })}
    >
      <FormField
        ui="shadcn"
        type="select-with-search"
        name={props.formFieldName}
        label={props.label}
        form={props.form}
        placeholder={`Select ${props.name}`}
        searchValue={props.searchValue}
        onSearchValueChange={props.onSearchValueChange}
        disableClientFilter={true}
        isLoading={props.isSearching}
        options={props.data.map((entity: any) => {
          if (props.renderFunction && typeof props.renderField === "string") {
            const renderValue = getNestedValue(entity, props.renderField);

            if (typeof renderValue === "string") {
              return [
                entity.id || "",
                renderValue,
                props.renderFunction(entity),
              ];
            }
          }

          if (props.renderField && entity[props.renderField]) {
            const renderValue = entity[props.renderField];
            if (typeof renderValue === "string") {
              return [entity.id || "", renderValue];
            }
          }

          if (typeof props.renderField === "string") {
            const renderValue = getNestedValue(entity, props.renderField);

            if (typeof renderValue === "string") {
              return [entity.id || "", renderValue];
            }
          }

          return [entity.id || "", entity.id || ""];
        })}
      />
    </div>
  );
}
