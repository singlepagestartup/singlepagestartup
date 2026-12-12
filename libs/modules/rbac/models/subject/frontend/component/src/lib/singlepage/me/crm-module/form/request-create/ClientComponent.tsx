"use client";

import { Component as Subject } from "@sps/rbac/models/subject/frontend/component";
import { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <Subject
      language={props.language}
      isServer={false}
      variant="authentication-me-default"
    >
      {({ data: subject }) => {
        if (!subject) {
          return <></>;
        }

        return (
          <Subject
            isServer={false}
            variant="crm-module-form-request-create"
            data={subject}
            crmModuleForm={props.crmModuleForm}
            language={props.language}
          />
        );
      }}
    </Subject>
  );
}
