"use client";
import type { IComponentProps } from "./interface";
export type { ISelectMethodCardProps } from "./interface";
import { Methods } from "../default/ClientComponent";

export function Component({
  variant = "me-authentication-select-method-card",
  language,
  copy,
  recovery,
  onSuccess,
}: IComponentProps = {}) {
  return (
    <div
      className="contents"
      data-module="rbac"
      data-model="subject"
      data-variant={variant}
    >
      <Methods
        language={language}
        copy={copy}
        recovery={recovery}
        onSuccess={onSuccess}
      />
    </div>
  );
}
