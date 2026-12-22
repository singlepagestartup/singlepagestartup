import type { IComponentProps, IComponentVariantProps } from "./interface";
export type { IComponentVariantProps } from "./interface";
import { Component as Layout } from "../../../layout/index";
import { Component as RbacModuleWidget } from "../../../../rbac/widget";

export function Component({
  variant = "rbac-module-subject-me-authentication-registration-split",
}: IComponentProps = {}) {
  return (
    <div data-module="host" data-model="page" data-variant={variant}>
      <Layout variant="website" cartButton={null}>
        <RbacModuleWidget variant="subject-me-authentication-registration-split" />
      </Layout>
    </div>
  );
}
