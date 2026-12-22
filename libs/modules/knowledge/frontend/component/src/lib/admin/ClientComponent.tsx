"use client";

import { Component as Chunk } from "./chunk/Component";

import { Component as Source } from "./source/Component";

import type { IComponentProps } from "./interface";
import { Component as ParentComponent } from "@sps/shared-frontend-components/singlepage/admin/panel/Component";

export function Component(props: IComponentProps) {
  const models = [
    {
      name: "chunk",
      Comp: Chunk,
    },
    {
      name: "source",
      Comp: Source,
    },
  ];

  return (
    <ParentComponent
      language={props.language}
      isServer={props.isServer}
      models={models}
      name="admin-panel"
      module="knowledge"
    />
  );
}
