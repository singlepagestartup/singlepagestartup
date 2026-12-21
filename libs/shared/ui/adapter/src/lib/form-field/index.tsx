"use client";

import {
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@sps/shared-ui-shadcn/form";
import { IComponentProps } from "./interface";
import { Component as Input } from "../input";
import { cn } from "@sps/shared-frontend-client-utils";

export function Component(props: IComponentProps) {
  return (
    <FormField
      control={props.form.control}
      name={props.name}
      rules={
        props.required
          ? {
              required:
                props.required === true
                  ? "This field is required."
                  : props.required,
            }
          : undefined
      }
      render={({ field }) => {
        return (
          <FormItem
            data-module={props["data-module"]}
            data-model={props["data-model"]}
            data-relation={props["data-relation"]}
            data-id={props["data-id"]}
            data-variant={props["data-variant"]}
            className={cn("w-full flex flex-col", props.className)}
          >
            <Input
              field={field}
              {...props}
              className={cn("order-2 w-full", props.inputClassName)}
            />
            {props.label && props.type !== "checkbox" ? (
              <div
                className={cn(
                  "flex items-center order-1 w-full",
                  props.labelContainerClassName,
                )}
              >
                <FormLabel className={cn("mb-2", props.labelClassName)}>
                  {props.label}
                </FormLabel>
                {props.children}
              </div>
            ) : null}
            {props.label && props.type === "checkbox" ? (
              <FormLabel className={cn("w-full order-3", props.labelClassName)}>
                {props.label}
              </FormLabel>
            ) : null}
            <FormMessage className={cn("order-4", props.messageClassName)} />
          </FormItem>
        );
      }}
    />
  );
}
