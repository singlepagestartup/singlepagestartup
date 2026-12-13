"use client";
import "client-only";
import type { IComponentProps } from "./interface";
import { Component as ChildComponent } from "./Component";
export default function Client(props: IComponentProps) {
  return <ChildComponent {...props} isServer={false} />;
}
