"use client";

import { Component as ParentComponent } from "@sps/blog/models/article/frontend/component";
import { isAdminRoute } from "@sps/shared-frontend-client-utils";
import { IComponentProps } from "./interface";
import { Component as AdminForm } from "../admin-v2-form";

export function Component(props: IComponentProps) {
  const isActive = isAdminRoute(props.url, "blog", "article");

  if (!isActive) {
    return null;
  }

  return (
    <div className="flex flex-col gap-3">
      <h1 className="text-3xl font-bold tracking-tight capitalize">Article</h1>

      <ParentComponent
        language={props.language}
        isServer={false}
        variant="admin-v2-table"
        adminForm={(adminProps) => {
          return (
            <AdminForm
              language={props.language}
              isServer={false}
              data={adminProps.data}
              variant="admin-v2-form"
              renderArticlePrivateFiles={props.renderArticlePrivateFiles}
              renderArticlePrivateWidgets={props.renderArticlePrivateWidgets}
            />
          );
        }}
      />
    </div>
  );
}
