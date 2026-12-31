"use client";
import { Component as StoreWorkspace } from "../subject-me-crm-module-store-workspace";
import { companies } from "../subject-me-crm-module-store-workspace/fixture";
import { demoWorkflows } from "../../../../crm/shared/demo-workflows";
import { variant, type IComponentProps } from "./interface";

// Persisted product links now lead to the store catalogue. Render its destination
// in the canvas so an old story bookmark cannot navigate away from Storybook.
export function Component({ empty, language = "ru" }: IComponentProps) {
  return (
    <div
      data-module="rbac"
      data-model="widget"
      data-variant={variant}
      data-redirect-to="/crm/workspace"
    >
      <StoreWorkspace
        variant="subject-me-crm-module-store-workspace"
        language={language}
        companies={empty ? [] : companies}
        workflows={demoWorkflows}
      />
    </div>
  );
}
