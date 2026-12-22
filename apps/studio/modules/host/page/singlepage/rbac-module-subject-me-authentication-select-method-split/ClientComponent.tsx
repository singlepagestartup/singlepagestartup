"use client";
import type { IComponentProps, ILoginPageProps } from "./interface";
export type { ILoginPageProps } from "./interface";

import { Component as Layout } from "../../../layout/index";
import { Component as RbacModuleWidget } from "../../../../rbac/widget";

export function Component({
  variant = "rbac-module-subject-me-authentication-select-method-split",
  copy,
}: IComponentProps = {}) {
  return (
    <div data-module="host" data-model="page" data-variant={variant}>
      <Layout variant="website" cartButton={null}>
        <RbacModuleWidget
          variant="subject-me-authentication-select-method-split"
          copy={copy}
        />
      </Layout>
    </div>
  );
}
