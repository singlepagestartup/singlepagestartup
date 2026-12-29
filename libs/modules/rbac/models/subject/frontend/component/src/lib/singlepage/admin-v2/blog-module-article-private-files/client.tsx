"use client";

import { api } from "@sps/rbac/models/subject/sdk/client";
import { Component as ChildComponent } from "./Component";
import type { IComponentProps } from "./interface";

export function Client(props: IComponentProps) {
  const files = api.blogModuleArticleFindByIdPrivateFileFind({
    articleId: props.blogModuleArticleId,
  });
  return (
    <ChildComponent
      language={props.language}
      blogModuleArticleId={props.blogModuleArticleId}
      data={files.error ? undefined : files.data}
      loading={files.isPending}
      reload={() => void files.refetch()}
    />
  );
}
