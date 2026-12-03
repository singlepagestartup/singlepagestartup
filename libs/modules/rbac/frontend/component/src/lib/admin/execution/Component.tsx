"use client";

import { Component as Execution } from "@sps/rbac/models/execution/frontend/component";
import type { IComponentProps } from "../interface";

export function Component({
  language,
  executionHref,
}: Pick<IComponentProps, "language" | "executionHref">) {
  return (
    <Execution
      language={language}
      isServer={false}
      variant="admin-v2-records"
      executionHref={executionHref}
    />
  );
}
