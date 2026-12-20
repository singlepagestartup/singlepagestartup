"use client";

import { api as blogModuleCategoryApi } from "@sps/blog/models/category/sdk/client";
import { Component as Editor } from "./ClientComponent";
import type { IAuthenticatedEditorProps } from "./interface";

export function Categories(props: IAuthenticatedEditorProps) {
  const categories = blogModuleCategoryApi.find({
    params: { limit: 100, orderBy: { and: [{ column: "id", method: "asc" }] } },
  });

  return (
    <Editor
      key={props.data.id}
      isServer={false}
      variant={props.variant}
      language={props.language}
      className={props.className}
      data={props.data}
      authenticated
      categories={{ data: categories.data, isError: categories.isError }}
    />
  );
}
