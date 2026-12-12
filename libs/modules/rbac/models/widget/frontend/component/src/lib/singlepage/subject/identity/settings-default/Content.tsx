"use client";
import { Component as Subject } from "@sps/rbac/models/subject/frontend/component";
import type { IContentProps } from "./interface";
export function Component(props: IContentProps) {
  return (
    <Subject
      language={props.language}
      isServer={false}
      variant="authentication-me-default"
    >
      {({ data }) => {
        if (!data) {
          return;
        }
        return (
          <Subject
            language={props.language}
            isServer={false}
            variant="identity-settings-default"
            data={data}
          />
        );
      }}
    </Subject>
  );
}
