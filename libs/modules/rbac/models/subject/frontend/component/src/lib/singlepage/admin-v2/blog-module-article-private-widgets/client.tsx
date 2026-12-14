"use client";

import { api } from "@sps/rbac/models/subject/sdk/client";
import { Component as ChildComponent } from "./Component";
import type { IComponentProps } from "./interface";

export function Client(props: IComponentProps) {
  const settings = api.blogArticlePrivateWidgetSettings({
    articleId: props.blogModuleArticleId,
  });
  return (
    <ChildComponent
      language={props.language}
      blogModuleArticleId={props.blogModuleArticleId}
      data={settings.error ? undefined : settings.data}
      loading={settings.isPending}
      reload={() => void settings.refetch()}
    />
  );
}
