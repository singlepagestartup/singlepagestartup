"use client";

import { Component as ParentComponent } from "@sps/agent/models/agent/frontend/component";
import { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <ParentComponent
      language={props.language}
      isServer={false}
      data={props.data}
      variant="admin-v2-form"
    />
  );
}
