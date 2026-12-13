"use client";
import "client-only";

import { Component as ChildComponent } from "./Component";
import { IComponentProps } from "./interface";

export default function Client(props: IComponentProps) {
  return (
    <ChildComponent
      language={props.language}
      isServer={props.isServer}
      variant={props.variant}
      className={props.className}
    />
  );
}
