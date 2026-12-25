"use client";

import {
  Form,
  Card,
  CardContent,
  Button,
  CardFooter,
  CardHeader,
} from "@sps/shared-ui-shadcn";
import { IComponentPropsExtended, IComponentProps } from "./interface";
import { UseFormReturn } from "react-hook-form";
import { ReactNode } from "react";
import { cn } from "@sps/shared-frontend-client-utils";
import { PublicReadCheckbox } from "./PublicReadCheckbox";
import { useAdminFormSubmit } from "./useAdminFormSubmit";

export function Component<M extends { id: string }, V>(
  props: IComponentPropsExtended<M, V, IComponentProps<M, V>> & {
    id?: string;
    module: string;
    form: UseFormReturn<any>;
    name: string;
    children: ReactNode;
    onSubmit: (data: any) => void;
    type?: "model" | "relation";
    status?: "idle" | "pending" | "success" | "error";
  },
) {
  const submit = useAdminFormSubmit(props);
  return (
    <div
      data-module={props.module}
      data-id={props.id || props.data?.id || undefined}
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
      <Form {...props.form}>
        <Card>
          <CardHeader className="text-lg font-semibold">
            {props?.id ? "Update" : "Create"} {props.name}
          </CardHeader>
          <CardContent className="flex flex-col gap-6 pb-10">
            {props.children}
          </CardContent>
          <CardFooter className="flex-wrap gap-4">
            <PublicReadCheckbox
              language={props.language}
              id={props.id ?? props.data?.id}
              disabled={props.status === "pending"}
            />
            <Button
              variant="primary"
              onClick={submit}
              disabled={props.status === "pending"}
              className={
                props.status === "success"
                  ? "bg-green-500"
                  : props.status === "error"
                    ? "bg-red-500"
                    : ""
              }
            >
              {props.status === "pending"
                ? "Loading..."
                : props?.id
                  ? "Update"
                  : "Create"}
            </Button>
          </CardFooter>
        </Card>
      </Form>
    </div>
  );
}
